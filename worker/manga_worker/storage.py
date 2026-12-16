"""Image storage shared with the backend. The worker reads originals and writes translated pages by
key; it uses the same setting names as the backend (FileStorage__*), so on Render both services read
one environment group.

- Local: a folder (development: the backend's storage folder, mounted into the container).
- S3: the private bucket.
"""
import os


class ImageNotFound(Exception):
    pass


def _check_key(key):
    # Keys come from the backend; still, never let one escape the storage root or bucket prefix.
    if not key or key.startswith("/") or "\\" in key or ".." in key.split("/"):
        raise ValueError(f"invalid storage key: {key!r}")
    return key


class LocalStorage:
    def __init__(self, root):
        self.root = os.path.abspath(root)

    def _path(self, key):
        return os.path.join(self.root, *_check_key(key).split("/"))

    def read(self, key):
        try:
            with open(self._path(key), "rb") as f:
                return f.read()
        except FileNotFoundError:
            raise ImageNotFound(key) from None

    def write(self, key, data, content_type):
        path = self._path(key)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(data)


class S3Storage:
    def __init__(self, bucket, region, access_key, secret_key, service_url=None):
        import boto3

        self.bucket = bucket
        self.client = boto3.client(
            "s3",
            region_name=region,
            aws_access_key_id=access_key or None,
            aws_secret_access_key=secret_key or None,
            endpoint_url=service_url or None,
        )

    def read(self, key):
        try:
            return self.client.get_object(Bucket=self.bucket, Key=_check_key(key))["Body"].read()
        except self.client.exceptions.NoSuchKey:
            raise ImageNotFound(key) from None

    def write(self, key, data, content_type):
        self.client.put_object(Bucket=self.bucket, Key=_check_key(key), Body=data, ContentType=content_type)


def storage_from_env():
    env = os.environ.get
    if env("FileStorage__Provider", "Local").lower() == "s3":
        return S3Storage(
            bucket=env("FileStorage__S3Bucket", ""),
            region=env("FileStorage__S3Region", "eu-north-1"),
            access_key=env("FileStorage__S3AccessKey", ""),
            secret_key=env("FileStorage__S3SecretKey", ""),
            service_url=env("FileStorage__S3ServiceUrl", ""),
        )
    return LocalStorage(env("FileStorage__LocalPath", "/storage"))
