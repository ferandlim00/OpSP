package services

import (
	"errors"
	"fmt"
	"strings"

	"backend/config"
	"backend/models"
	"backend/utils"

	"gorm.io/gorm"
)

type AuthService struct {
	db  *gorm.DB
	cfg *config.Config
}

func NewAuthService(db *gorm.DB, cfg *config.Config) *AuthService {
	return &AuthService{db: db, cfg: cfg}
}

type LoginInput struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string      `json:"token"`
	User  models.User `json:"user"`
}

type UpdateMyProfileInput struct {
	Name     string `json:"name"`
	Username string `json:"username"`
	Email    string `json:"email"`
	Phone    string `json:"phone"`
	Address  string `json:"address"`
}

type ChangeMyPasswordInput struct {
	CurrentPassword string `json:"current_password"`
	NewPassword     string `json:"new_password"`
}

func (s *AuthService) Login(input LoginInput) (*LoginResponse, error) {
	var user models.User

	err := s.db.Preload("Role").Preload("Employee").Where("username = ?", strings.TrimSpace(input.Username)).First(&user).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("username atau password salah")
		}
		return nil, err
	}

	if !user.IsActive {
		return nil, errors.New("akun ini dinonaktifkan, hubungi Owner")
	}

	match, err := utils.CheckPasswordHash(input.Password, user.Password)
	if err != nil || !match {
		return nil, errors.New("username atau password salah")
	}

	token, err := utils.GenerateToken(
		user.ID,
		user.Username,
		string(user.Role.Name),
		s.cfg.JWTSecret,
		24,
	)
	if err != nil {
		return nil, errors.New("gagal membuat token login")
	}

	return &LoginResponse{
		Token: token,
		User:  user,
	}, nil
}

// GetProfile mengambil data lengkap user yang sedang login beserta Role & Employee (Read-Only untuk Gaji/Role)
func (s *AuthService) GetProfile(userID uint) (*models.User, error) {
	var user models.User
	if err := s.db.Preload("Role").Preload("Employee").First(&user, userID).Error; err != nil {
		return nil, errors.New("profil pengguna tidak ditemukan")
	}
	return &user, nil
}

// UpdateProfile memperbarui identitas pribadi (Nama, Username, Email, No. HP, Alamat)
// TANPA mengizinkan perubahan Role, Jabatan, maupun Nominal Gaji (Anti-Privilege Escalation).
func (s *AuthService) UpdateProfile(userID uint, in UpdateMyProfileInput) (*models.User, error) {
	var user models.User
	if err := s.db.Preload("Role").Preload("Employee").First(&user, userID).Error; err != nil {
		return nil, errors.New("pengguna tidak ditemukan")
	}

	cleanName := utils.SanitizeString(in.Name)
	if cleanName == "" {
		return nil, errors.New("nama lengkap wajib diisi")
	}

	cleanUsername := strings.ToLower(utils.SanitizeString(in.Username))
	if len(cleanUsername) < 3 {
		return nil, errors.New("username minimal 3 karakter")
	}

	// Cek duplikasi username jika diubah
	if !strings.EqualFold(cleanUsername, user.Username) {
		var uCount int64
		s.db.Model(&models.User{}).Where("username = ? AND id <> ?", cleanUsername, user.ID).Count(&uCount)
		if uCount > 0 {
			return nil, errors.New("username tersebut sudah dipakai akun lain, silakan pilih username lain")
		}
	}

	cleanEmail := strings.TrimSpace(in.Email)
	if cleanEmail != "" && !strings.EqualFold(cleanEmail, user.Email) {
		var eCount int64
		s.db.Model(&models.User{}).Where("email = ? AND id <> ?", cleanEmail, user.ID).Count(&eCount)
		if eCount > 0 {
			return nil, errors.New("alamat email tersebut sudah terdaftar pada akun lain")
		}
	}

	err := s.db.Transaction(func(tx *gorm.DB) error {
		user.Name = cleanName
		user.Username = cleanUsername
		user.Email = cleanEmail
		if err := tx.Save(&user).Error; err != nil {
			return err
		}

		// Untuk staf non-Owner, sinkronkan nama, nomor HP, dan alamat pada tabel employees
		if user.Role.Name != models.RoleOwner {
			var emp models.Employee
			if err := tx.Where("user_id = ?", user.ID).First(&emp).Error; err == nil {
				emp.Name = cleanName
				emp.Phone = utils.SanitizeString(in.Phone)
				emp.Address = utils.SanitizeString(in.Address)
				if err := tx.Save(&emp).Error; err != nil {
					return err
				}
			} else if strings.TrimSpace(in.Phone) != "" || strings.TrimSpace(in.Address) != "" {
				newEmp := models.Employee{
					UserID:       user.ID,
					EmployeeCode: fmt.Sprintf("EMP-%03d", user.ID),
					Name:         cleanName,
					SalaryType:   models.SalaryMonthly,
					Phone:        utils.SanitizeString(in.Phone),
					Address:      utils.SanitizeString(in.Address),
				}
				if err := tx.Create(&newEmp).Error; err != nil {
					return err
				}
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	var updated models.User
	s.db.Preload("Role").Preload("Employee").First(&updated, user.ID)
	return &updated, nil
}

// ChangePassword memverifikasi password lama dengan Argon2id lalu menyimpan hash password baru
func (s *AuthService) ChangePassword(userID uint, in ChangeMyPasswordInput) error {
	if strings.TrimSpace(in.CurrentPassword) == "" {
		return errors.New("password saat ini wajib diisi untuk verifikasi keamanan")
	}
	if len(strings.TrimSpace(in.NewPassword)) < 6 {
		return errors.New("password baru minimal 6 karakter")
	}
	if in.CurrentPassword == in.NewPassword {
		return errors.New("password baru harus berbeda dari password lama Anda")
	}

	var user models.User
	if err := s.db.First(&user, userID).Error; err != nil {
		return errors.New("pengguna tidak ditemukan")
	}

	match, err := utils.CheckPasswordHash(in.CurrentPassword, user.Password)
	if err != nil || !match {
		return errors.New("password saat ini yang Anda masukkan salah")
	}

	newHash, err := utils.HashPassword(in.NewPassword)
	if err != nil {
		return errors.New("gagal mengenkripsi password baru")
	}

	return s.db.Model(&user).Update("password", newHash).Error
}
