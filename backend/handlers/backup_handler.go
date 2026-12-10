package handlers

import (
	"fmt"
	"path/filepath"
	"strings"

	"backend/middleware"
	"backend/services"
	"backend/utils"

	"github.com/gofiber/fiber/v2"
)

type BackupHandler struct {
	service *services.BackupService
}

func NewBackupHandler(service *services.BackupService) *BackupHandler {
	return &BackupHandler{service: service}
}

// GET /api/database/backup (Khusus OWNER)
func (h *BackupHandler) DownloadBackup(c *fiber.Ctx) error {
	sqlBytes, filename, err := h.service.ExportSQL()
	if err != nil {
		return utils.ErrorResponse(c, fiber.StatusInternalServerError, "Gagal mengekspor database", err.Error())
	}

	middleware.RecordSecurityEvent(c, "DATABASE_BACKUP_DOWNLOADED", fmt.Sprintf("Owner mengunduh backup SQL (%s, %d bytes)", filename, len(sqlBytes)))

	c.Set("Content-Type", "application/sql; charset=utf-8")
	c.Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	c.Set("Cache-Control", "no-store")
	return c.Status(fiber.StatusOK).Send(sqlBytes)
}

// POST /api/database/restore (Khusus OWNER — multipart/form-data field "file")
func (h *BackupHandler) RestoreBackup(c *fiber.Ctx) error {
	fileHeader, err := c.FormFile("file")
	if err != nil || fileHeader == nil {
		return utils.ErrorResponse(c, fiber.StatusBadRequest, "Pilih file backup berformat .sql terlebih dahulu", nil)
	}

	ext := strings.ToLower(filepath.Ext(strings.TrimSpace(fileHeader.Filename)))
	if ext != ".sql" {
		return utils.ErrorResponse(c, fiber.StatusBadRequest, "Format file tidak didukung. Wajib menggunakan file .sql", nil)
	}

	f, err := fileHeader.Open()
	if err != nil {
		return utils.ErrorResponse(c, fiber.StatusBadRequest, "Gagal membuka file backup .sql", err.Error())
	}
	defer f.Close()

	count, err := h.service.RestoreSQL(f)
	if err != nil {
		middleware.RecordSecurityEvent(c, "DATABASE_RESTORE_FAILED", err.Error())
		return utils.ErrorResponse(c, fiber.StatusBadRequest, err.Error(), nil)
	}

	middleware.RecordSecurityEvent(c, "DATABASE_RESTORED", fmt.Sprintf("Owner me-restore database dari %s (%d pernyataan SQL dijalankan)", fileHeader.Filename, count))
	return utils.SuccessResponse(c, fiber.StatusOK, fmt.Sprintf("Database berhasil dipulihkan! (%d perintah SQL selesai dijalankan)", count), fiber.Map{
		"statements_executed": count,
		"filename":            fileHeader.Filename,
	})
}
