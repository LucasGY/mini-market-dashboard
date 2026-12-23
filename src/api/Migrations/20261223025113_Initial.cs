using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Api.Migrations
{
    /// <inheritdoc />
    public partial class Initial : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "LatestSnapshot",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false),
                    Revision = table.Column<long>(type: "INTEGER", nullable: false),
                    GeneratedAtUtcMs = table.Column<long>(type: "INTEGER", nullable: false),
                    SpxCloseHundredths = table.Column<long>(type: "INTEGER", nullable: false),
                    SpxLevelHundredths = table.Column<long>(type: "INTEGER", nullable: false),
                    NdxCloseHundredths = table.Column<long>(type: "INTEGER", nullable: false),
                    NdxLevelHundredths = table.Column<long>(type: "INTEGER", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LatestSnapshot", x => x.Id);
                    table.CheckConstraint("Ndx", "NdxCloseHundredths > 0 AND 100 * NdxLevelHundredths BETWEEN 97 * NdxCloseHundredths AND 103 * NdxCloseHundredths");
                    table.CheckConstraint("Singleton", "Id = 1 AND Revision > 0 AND GeneratedAtUtcMs > 0");
                    table.CheckConstraint("Spx", "SpxCloseHundredths > 0 AND 100 * SpxLevelHundredths BETWEEN 97 * SpxCloseHundredths AND 103 * SpxCloseHundredths");
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "LatestSnapshot");
        }
    }
}
