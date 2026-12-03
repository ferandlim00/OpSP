package handlers

import (
	"fmt"
	"strconv"
	"strings"
	"time"

	"backend/models"
	"backend/services"
	"backend/utils"

	"github.com/gofiber/fiber/v2"
)

type SupplierHandler struct {
	service services.SupplierService
}

type SupplierInputDTO struct {
	Code     string `json:"code"`
	Name     string `json:"name"`
	Phone    string `json:"phone"`
	Email    string `json:"email"`
	Address  string `json:"address"`
	PIC      string `json:"pic"`
	IsActive *bool  `json:"is_active"`
	Note     string `json:"note"`
}

func NewSupplierHandler(service services.SupplierService) *SupplierHandler {
	return &SupplierHandler{service: service}
}

func (h *SupplierHandler) GetAll(c *fiber.Ctx) error {
	suppliers, err := h.service.GetAll()
	if err != nil {
		return utils.ErrorResponse(c, fiber.StatusInternalServerError, "Gagal mengambil data supplier", err.Error())
	}
	return utils.SuccessResponse(c, fiber.StatusOK, "Data supplier berhasil diambil", suppliers)
}

func (h *SupplierHandler) GetByID(c *fiber.Ctx) error {
	id, err := strconv.ParseUint(c.Params("id"), 10, 32)
	if err != nil || id == 0 {
		return utils.ErrorResponse(c, fiber.StatusBadRequest, "ID tidak valid", nil)
	}

	supplier, err := h.service.GetByID(uint(id))
	if err != nil {
		return utils.ErrorResponse(c, fiber.StatusNotFound, "Supplier tidak ditemukan", err.Error())
	}

	return utils.SuccessResponse(c, fiber.StatusOK, "Data supplier berhasil diambil", supplier)
}

func (h *SupplierHandler) Create(c *fiber.Ctx) error {
	var in SupplierInputDTO
	if err := c.BodyParser(&in); err != nil {
		return utils.ErrorResponse(c, fiber.StatusBadRequest, "Format input tidak valid", err.Error())
	}

	name := utils.SanitizeString(in.Name)
	if name == "" {
		return utils.ErrorResponse(c, fiber.StatusBadRequest, "Nama supplier wajib diisi", nil)
	}

	code := utils.SanitizeString(in.Code)
	if code == "" {
		code = fmt.Sprintf("SUP-%s", time.Now().Format("060102150405"))
	}

	isActive := true
	if in.IsActive != nil {
		isActive = *in.IsActive
	}

	supplier := models.Supplier{
		Code:     code,
		Name:     name,
		Phone:    utils.SanitizeString(in.Phone),
		Email:    strings.TrimSpace(in.Email),
		Address:  utils.SanitizeString(in.Address),
		PIC:      utils.SanitizeString(in.PIC),
		IsActive: isActive,
		Note:     utils.SanitizeString(in.Note),
	}

	if err := h.service.Create(&supplier); err != nil {
		return utils.ErrorResponse(c, fiber.StatusInternalServerError, "Gagal membuat supplier", err.Error())
	}

	return utils.SuccessResponse(c, fiber.StatusCreated, "Supplier berhasil dibuat", supplier)
}

func (h *SupplierHandler) Update(c *fiber.Ctx) error {
	id, err := strconv.ParseUint(c.Params("id"), 10, 32)
	if err != nil || id == 0 {
		return utils.ErrorResponse(c, fiber.StatusBadRequest, "ID tidak valid", nil)
	}

	existing, err := h.service.GetByID(uint(id))
	if err != nil {
		return utils.ErrorResponse(c, fiber.StatusNotFound, "Supplier tidak ditemukan", err.Error())
	}

	var in SupplierInputDTO
	if err := c.BodyParser(&in); err != nil {
		return utils.ErrorResponse(c, fiber.StatusBadRequest, "Format input tidak valid", err.Error())
	}

	name := utils.SanitizeString(in.Name)
	if name == "" {
		return utils.ErrorResponse(c, fiber.StatusBadRequest, "Nama supplier wajib diisi", nil)
	}

	existing.ID = uint(id)
	if strings.TrimSpace(in.Code) != "" {
		existing.Code = utils.SanitizeString(in.Code)
	}
	existing.Name = name
	existing.Phone = utils.SanitizeString(in.Phone)
	existing.Email = strings.TrimSpace(in.Email)
	existing.Address = utils.SanitizeString(in.Address)
	existing.PIC = utils.SanitizeString(in.PIC)
	if in.IsActive != nil {
		existing.IsActive = *in.IsActive
	}
	existing.Note = utils.SanitizeString(in.Note)

	if err := h.service.Update(existing); err != nil {
		return utils.ErrorResponse(c, fiber.StatusInternalServerError, "Gagal mengupdate supplier", err.Error())
	}

	return utils.SuccessResponse(c, fiber.StatusOK, "Supplier berhasil diupdate", existing)
}

func (h *SupplierHandler) Delete(c *fiber.Ctx) error {
	id, err := strconv.ParseUint(c.Params("id"), 10, 32)
	if err != nil || id == 0 {
		return utils.ErrorResponse(c, fiber.StatusBadRequest, "ID tidak valid", nil)
	}

	if err := h.service.Delete(uint(id)); err != nil {
		return utils.ErrorResponse(c, fiber.StatusBadRequest, err.Error(), nil)
	}

	return utils.SuccessResponse(c, fiber.StatusOK, "Supplier berhasil dihapus permanen dari database!", nil)
}
