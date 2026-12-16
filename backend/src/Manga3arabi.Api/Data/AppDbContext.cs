using Manga3arabi.Api.Entities;
using Microsoft.EntityFrameworkCore;

namespace Manga3arabi.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<User> Users => Set<User>();

    public DbSet<Project> Projects => Set<Project>();

    public DbSet<Page> Pages => Set<Page>();

    public DbSet<CreditCharge> CreditCharges => Set<CreditCharge>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<User>(user =>
        {
            user.Property(u => u.Email).HasMaxLength(254);
            user.Property(u => u.NormalizedEmail).HasMaxLength(254);
            user.HasIndex(u => u.NormalizedEmail).IsUnique();
            user.Property(u => u.DisplayName).HasMaxLength(60);
            user.Property(u => u.Role).HasMaxLength(20);
        });

        model.Entity<Project>(project =>
        {
            project.Property(p => p.Title).HasMaxLength(120);
            project.Property(p => p.SourceLanguage).HasMaxLength(8);
            project.Property(p => p.ArabicStyle).HasMaxLength(16);
            project.Property(p => p.Notes).HasMaxLength(2000);
            project.OwnsMany(p => p.Characters, characters => characters.ToJson());
            project.HasOne(p => p.User).WithMany(u => u.Projects).HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.Cascade);
            project.HasIndex(p => new { p.UserId, p.UpdatedAt });
        });

        model.Entity<Page>(page =>
        {
            page.Property(p => p.OriginalFileName).HasMaxLength(260);
            page.Property(p => p.OriginalKey).HasMaxLength(300);
            page.Property(p => p.TranslatedKey).HasMaxLength(300);
            page.Property(p => p.ContentType).HasMaxLength(40);
            page.Property(p => p.Status).HasConversion<string>().HasMaxLength(16);
            page.Property(p => p.Stage).HasMaxLength(16);
            page.Property(p => p.ErrorCode).HasMaxLength(40);
            page.Property(p => p.TranslationModel).HasMaxLength(60);
            page.Property(p => p.ExtractJson).HasColumnType("jsonb");
            page.Property(p => p.TranslationJson).HasColumnType("jsonb");
            page.Property(p => p.CostUsd).HasPrecision(12, 8);
            page.HasOne(p => p.Project).WithMany(p => p.Pages).HasForeignKey(p => p.ProjectId).OnDelete(DeleteBehavior.Cascade);
            page.HasIndex(p => new { p.ProjectId, p.Number });
        });

        model.Entity<CreditCharge>(charge =>
        {
            charge.Property(c => c.Status).HasConversion<string>().HasMaxLength(16);
            charge.HasIndex(c => new { c.UserId, c.Day });
            // At most one open reservation per page.
            charge.HasIndex(c => c.PageId).IsUnique().HasFilter("status = 'Reserved'");
            // No foreign keys: charges outlive deleted pages and projects, so a user cannot get
            // credits back by deleting a translated chapter.
        });
    }
}
