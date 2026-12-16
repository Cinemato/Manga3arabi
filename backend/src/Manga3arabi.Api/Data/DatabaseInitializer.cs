using Manga3arabi.Api.Auth;
using Manga3arabi.Api.Configuration;
using Manga3arabi.Api.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Manga3arabi.Api.Data;

public static class DatabaseInitializer
{
    public static async Task InitializeAsync(IServiceProvider services)
    {
        using IServiceScope scope = services.CreateScope();
        IServiceProvider provider = scope.ServiceProvider;
        AppDbContext db = provider.GetRequiredService<AppDbContext>();

        if (provider.GetRequiredService<IOptions<DatabaseSettings>>().Value.MigrateOnStartup)
        {
            await db.Database.MigrateAsync();
        }

        await SeedAdminAsync(db, provider.GetRequiredService<IOptions<AdminSeedSettings>>().Value,
            provider.GetRequiredService<IPasswordHasher<User>>());
    }

    // Creates the first admin from AdminSeed settings if no account uses that email yet.
    private static async Task SeedAdminAsync(AppDbContext db, AdminSeedSettings seed, IPasswordHasher<User> hasher)
    {
        if (string.IsNullOrWhiteSpace(seed.Email) || string.IsNullOrWhiteSpace(seed.Password))
        {
            return;
        }
        string normalized = EmailAddresses.Normalize(seed.Email);
        if (await db.Users.AnyAsync(u => u.NormalizedEmail == normalized))
        {
            return;
        }
        User admin = new User
        {
            Email = EmailAddresses.Clean(seed.Email),
            NormalizedEmail = normalized,
            DisplayName = string.IsNullOrWhiteSpace(seed.DisplayName) ? "Admin" : seed.DisplayName,
            Role = Roles.Admin,
            CreatedAt = DateTime.UtcNow,
        };
        admin.LastLoginAt = admin.CreatedAt;
        admin.PasswordHash = hasher.HashPassword(admin, seed.Password);
        db.Users.Add(admin);
        await db.SaveChangesAsync();
    }
}
