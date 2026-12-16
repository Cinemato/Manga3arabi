using System.Security.Cryptography;
using System.Text;
using Amazon;
using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;
using Manga3arabi.Api.Configuration;
using Microsoft.Extensions.Options;

namespace Manga3arabi.Api.Storage;

// Private file storage. Nothing is public: the browser only ever gets short-lived signed links.
public interface IFileStorage
{
    Task SaveAsync(string key, Stream content, string contentType, CancellationToken cancellationToken = default);

    Task<Stream?> OpenReadAsync(string key, CancellationToken cancellationToken = default);

    Task DeleteAsync(string key, CancellationToken cancellationToken = default);

    // Deletes every file whose key starts with the prefix (a project's or page's folder).
    // Best effort: it always runs after the database rows are gone, so a storage failure is
    // logged (leftover files) instead of failing a delete that already happened.
    Task DeletePrefixAsync(string prefix, CancellationToken cancellationToken = default);

    // A link that works for SignedUrlMinutes. downloadName makes the browser save instead of show.
    string GetReadUrl(string key, string? downloadName = null);
}

// Keys hold only random ids, so they reveal nothing and cannot be guessed.
public static class StorageKeys
{
    public static string Project(Guid projectId)
    {
        return $"projects/{projectId:N}/";
    }

    public static string PageFolder(Guid projectId, Guid pageId)
    {
        return $"{Project(projectId)}pages/{pageId:N}/";
    }

    public static string Original(Guid projectId, Guid pageId, string extension)
    {
        return $"{PageFolder(projectId, pageId)}original{extension}";
    }

    public static string Translated(Guid projectId, Guid pageId)
    {
        return $"{PageFolder(projectId, pageId)}translated.jpg";
    }
}

public class S3FileStorage : IFileStorage
{
    private readonly AmazonS3Client _client;
    private readonly string _bucket;
    private readonly bool _isHttps;
    private readonly TimeSpan _linkLifetime;
    private readonly ILogger<S3FileStorage> _logger;

    public S3FileStorage(IOptions<FileStorageSettings> options, ILogger<S3FileStorage> logger)
    {
        _logger = logger;
        FileStorageSettings settings = options.Value;
        AmazonS3Config config = new AmazonS3Config();
        if (string.IsNullOrWhiteSpace(settings.S3ServiceUrl))
        {
            config.RegionEndpoint = RegionEndpoint.GetBySystemName(settings.S3Region);
        }
        else
        {
            config.ServiceURL = settings.S3ServiceUrl;
            config.AuthenticationRegion = settings.S3Region;
            config.ForcePathStyle = true;
        }
        config.RequestChecksumCalculation = RequestChecksumCalculation.WHEN_REQUIRED;
        config.ResponseChecksumValidation = ResponseChecksumValidation.WHEN_REQUIRED;
        _client = new AmazonS3Client(new BasicAWSCredentials(settings.S3AccessKey, settings.S3SecretKey), config);
        _bucket = settings.S3Bucket;
        _isHttps = string.IsNullOrWhiteSpace(settings.S3ServiceUrl)
            || settings.S3ServiceUrl.StartsWith("https://", StringComparison.OrdinalIgnoreCase);
        _linkLifetime = TimeSpan.FromMinutes(settings.SignedUrlMinutes);
    }

    public async Task SaveAsync(string key, Stream content, string contentType, CancellationToken cancellationToken = default)
    {
        PutObjectRequest request = new PutObjectRequest
        {
            BucketName = _bucket,
            Key = key,
            InputStream = content,
            ContentType = contentType,
            AutoCloseStream = false,
            DisablePayloadSigning = _isHttps,
        };
        await _client.PutObjectAsync(request, cancellationToken);
    }

    public async Task<Stream?> OpenReadAsync(string key, CancellationToken cancellationToken = default)
    {
        try
        {
            GetObjectResponse response = await _client.GetObjectAsync(_bucket, key, cancellationToken);
            return response.ResponseStream;
        }
        catch (AmazonS3Exception exception) when (exception.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            return null;
        }
    }

    public async Task DeleteAsync(string key, CancellationToken cancellationToken = default)
    {
        await _client.DeleteObjectAsync(_bucket, key, cancellationToken);
    }

    public async Task DeletePrefixAsync(string prefix, CancellationToken cancellationToken = default)
    {
        try
        {
            ListObjectsV2Request list = new ListObjectsV2Request { BucketName = _bucket, Prefix = prefix };
            while (true)
            {
                ListObjectsV2Response page = await _client.ListObjectsV2Async(list, cancellationToken);
                List<S3Object> objects = page.S3Objects ?? new List<S3Object>();
                if (objects.Count > 0)
                {
                    DeleteObjectsResponse deleted = await _client.DeleteObjectsAsync(new DeleteObjectsRequest
                    {
                        BucketName = _bucket,
                        Objects = objects.Select(o => new KeyVersion { Key = o.Key }).ToList(),
                    }, cancellationToken);
                    if (deleted.DeleteErrors?.Count > 0)
                    {
                        _logger.LogError("S3 kept {Count} files under {Prefix}: {Error}", deleted.DeleteErrors.Count, prefix, deleted.DeleteErrors[0].Message);
                    }
                }
                if (page.IsTruncated != true)
                {
                    break;
                }
                list.ContinuationToken = page.NextContinuationToken;
            }
        }
        catch (AmazonS3Exception exception)
        {
            _logger.LogError(exception, "Could not delete the files under {Prefix}; they are left in the bucket", prefix);
        }
    }

    public string GetReadUrl(string key, string? downloadName = null)
    {
        GetPreSignedUrlRequest request = new GetPreSignedUrlRequest
        {
            BucketName = _bucket,
            Key = key,
            Verb = HttpVerb.GET,
            Expires = DateTime.UtcNow.Add(_linkLifetime),
            Protocol = _isHttps ? Protocol.HTTPS : Protocol.HTTP,
        };
        if (downloadName != null)
        {
            request.ResponseHeaderOverrides.ContentDisposition = ContentDisposition(downloadName);
        }
        return _client.GetPreSignedURL(request);
    }

    public static string ContentDisposition(string fileName)
    {
        string ascii = new string(fileName.Select(c => c < 128 && c != '"' && !char.IsControl(c) ? c : '_').ToArray());
        return $"attachment; filename=\"{ascii}\"; filename*=UTF-8''{Uri.EscapeDataString(fileName)}";
    }
}

// Development storage: files on disk, served by FilesController through HMAC-signed links that
// behave like S3 presigned URLs.
public class LocalFileStorage : IFileStorage
{
    private readonly string _root;
    private readonly FileLinkSigner _signer;

    public LocalFileStorage(IOptions<FileStorageSettings> options, IWebHostEnvironment environment, FileLinkSigner signer)
    {
        string path = options.Value.LocalPath;
        _root = Path.GetFullPath(Path.IsPathRooted(path) ? path : Path.Combine(environment.ContentRootPath, path));
        _signer = signer;
        Directory.CreateDirectory(_root);
    }

    public string PathFor(string key)
    {
        string full = Path.GetFullPath(Path.Combine(_root, key));
        if (!full.StartsWith(_root + Path.DirectorySeparatorChar, StringComparison.Ordinal))
        {
            throw new ArgumentException("Key escapes the storage folder.", nameof(key));
        }
        return full;
    }

    public async Task SaveAsync(string key, Stream content, string contentType, CancellationToken cancellationToken = default)
    {
        string path = PathFor(key);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        await using FileStream file = File.Create(path);
        await content.CopyToAsync(file, cancellationToken);
    }

    public Task<Stream?> OpenReadAsync(string key, CancellationToken cancellationToken = default)
    {
        string path = PathFor(key);
        Stream? stream = File.Exists(path) ? File.OpenRead(path) : null;
        return Task.FromResult(stream);
    }

    public Task DeleteAsync(string key, CancellationToken cancellationToken = default)
    {
        string path = PathFor(key);
        if (File.Exists(path))
        {
            File.Delete(path);
        }
        return Task.CompletedTask;
    }

    public Task DeletePrefixAsync(string prefix, CancellationToken cancellationToken = default)
    {
        // Prefixes are always folders ("projects/<id>/").
        string path = PathFor(prefix.TrimEnd('/'));
        if (Directory.Exists(path))
        {
            Directory.Delete(path, recursive: true);
        }
        return Task.CompletedTask;
    }

    public string GetReadUrl(string key, string? downloadName = null)
    {
        return _signer.CreateUrl(key, downloadName);
    }
}

public class FileLinkSigner
{
    private readonly byte[] _secret;
    private readonly TimeSpan _lifetime;
    private readonly TimeProvider _time;

    public FileLinkSigner(IOptions<AuthSettings> auth, IOptions<FileStorageSettings> storage, TimeProvider time)
    {
        // Derived from the sign-in key, so there is no second secret to manage.
        _secret = SHA256.HashData(Encoding.UTF8.GetBytes("file-links:" + auth.Value.SigningKey));
        _lifetime = TimeSpan.FromMinutes(storage.Value.SignedUrlMinutes);
        _time = time;
    }

    public string CreateUrl(string key, string? downloadName)
    {
        long expires = _time.GetUtcNow().Add(_lifetime).ToUnixTimeSeconds();
        string url = $"/api/files/{key}?expires={expires}&sig={Sign(key, expires, downloadName)}";
        if (downloadName != null)
        {
            url += "&download=" + Uri.EscapeDataString(downloadName);
        }
        return url;
    }

    public bool IsValid(string key, long expires, string? signature, string? downloadName)
    {
        if (signature == null || expires < _time.GetUtcNow().ToUnixTimeSeconds())
        {
            return false;
        }
        byte[] expected = Encoding.ASCII.GetBytes(Sign(key, expires, downloadName));
        return CryptographicOperations.FixedTimeEquals(expected, Encoding.ASCII.GetBytes(signature));
    }

    private string Sign(string key, long expires, string? downloadName)
    {
        byte[] hash = HMACSHA256.HashData(_secret, Encoding.UTF8.GetBytes($"{key}\n{expires}\n{downloadName}"));
        return Convert.ToHexStringLower(hash);
    }
}
