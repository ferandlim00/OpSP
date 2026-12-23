package services

import (
	"errors"
	"fmt"
	"strings"
	"time"

	"backend/models"

	"gorm.io/gorm"
)

type PayrollService struct {
	db *gorm.DB
}

func NewPayrollService(db *gorm.DB) *PayrollService {
	return &PayrollService{db: db}
}

type DeductionInput struct {
	Type   models.DeductionType `json:"type"`
	Amount float64              `json:"amount"`
	Reason string               `json:"reason"`
}

type CreatePayrollInput struct {
	EmployeeID    uint             `json:"employee_id"`
	UserID        uint             `json:"user_id"`
	PayType       string           `json:"pay_type"`     // DAILY, WEEKLY, MONTHLY
	PeriodStart   string           `json:"period_start"` // YYYY-MM-DD
	PeriodEnd     string           `json:"period_end"`   // YYYY-MM-DD
	DaysPresent   int              `json:"days_present"`
	DaysLate      int              `json:"days_late"`
	Month         int              `json:"month"`
	Year          int              `json:"year"`
	BaseSalary    float64          `json:"base_salary"`
	Bonus         float64          `json:"bonus"`
	PaymentStatus string           `json:"payment_status"`
	Note          string           `json:"note"`
	Deductions    []DeductionInput `json:"deductions"`
}

type PayrollPreviewResult struct {
	EmployeeID             uint              `json:"employee_id"`
	UserID                 uint              `json:"user_id"`
	EmployeeCode           string            `json:"employee_code"`
	Name                   string            `json:"name"`
	Role                   string            `json:"role"`
	Position               string            `json:"position"`
	SalaryType             models.SalaryType `json:"salary_type"`
	UnitSalaryRate         float64           `json:"unit_salary_rate"` // Tarif per hari / per minggu / per bulan di profil
	LateDeductionRate      float64           `json:"late_deduction_rate"`
	PeriodStart            string            `json:"period_start"`
	PeriodEnd              string            `json:"period_end"`
	WorkStartTime          string            `json:"work_start_time"`
	DaysPresent            int               `json:"days_present"`
	DaysOnTime             int               `json:"days_on_time"`
	DaysLate               int               `json:"days_late"`
	CalculatedBaseSalary   float64           `json:"calculated_base_salary"`
	SuggestedLateDeduction float64           `json:"suggested_late_deduction"`
	SuggestedNetSalary     float64           `json:"suggested_net_salary"`
}

func (s *PayrollService) getWorkStartTime() string {
	var st models.Setting
	if err := s.db.Where("`key` = ?", "work_start_time").First(&st).Error; err == nil && strings.TrimSpace(st.Value) != "" {
		return strings.TrimSpace(st.Value)
	}
	return "08:00"
}

func (s *PayrollService) GetAll() ([]models.Payroll, error) {
	var list []models.Payroll
	err := s.db.
		Preload("Employee").
		Preload("Employee.User").
		Preload("Employee.User.Role").
		Preload("Deductions").
		Order("year DESC, month DESC, created_at DESC").
		Find(&list).Error
	return list, err
}

// GetEmployees hanya mengembalikan karyawan non-OWNER (ADMIN & EMPLOYEE)
func (s *PayrollService) GetEmployees() ([]models.Employee, error) {
	var list []models.Employee
	if err := s.db.Preload("User").Preload("User.Role").Find(&list).Error; err != nil {
		return nil, err
	}
	filtered := make([]models.Employee, 0, len(list))
	for _, emp := range list {
		if emp.User.Role.Name == models.RoleOwner {
			continue
		}
		filtered = append(filtered, emp)
	}
	return filtered, nil
}

// CalculatePreview menghitung otomatis kehadiran & hak gaji karyawan sesuai SalaryType (Harian / Mingguan / Bulanan)
func (s *PayrollService) CalculatePreview(userID uint, startStr, endStr string) (*PayrollPreviewResult, error) {
	if userID == 0 {
		return nil, errors.New("pilih karyawan terlebih dahulu")
	}

	var user models.User
	if err := s.db.Preload("Role").First(&user, userID).Error; err != nil {
		return nil, errors.New("user tidak ditemukan")
	}
	if user.Role.Name == models.RoleOwner {
		return nil, errors.New("akun Owner tidak masuk perhitungan gaji")
	}

	var emp models.Employee
	if err := s.db.Where("user_id = ?", user.ID).First(&emp).Error; err != nil {
		pos := "Staf Operasional"
		if user.Role.Name == models.RoleAdmin {
			pos = "Admin Operasional"
		}
		emp = models.Employee{
			UserID:       user.ID,
			EmployeeCode: fmt.Sprintf("EMP-%03d", user.ID),
			Name:         user.Name,
			Position:     pos,
			SalaryType:   models.SalaryMonthly,
		}
		s.db.Create(&emp)
	}

	now := time.Now()
	var startDate, endDate time.Time
	var err error
	if strings.TrimSpace(startStr) != "" {
		startDate, err = time.ParseInLocation("2006-01-02", strings.TrimSpace(startStr), now.Location())
		if err != nil {
			return nil, errors.New("format tanggal mulai tidak valid (YYYY-MM-DD)")
		}
	} else {
		startDate = time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location())
	}

	if strings.TrimSpace(endStr) != "" {
		endDate, err = time.ParseInLocation("2006-01-02", strings.TrimSpace(endStr), now.Location())
		if err != nil {
			return nil, errors.New("format tanggal selesai tidak valid (YYYY-MM-DD)")
		}
	} else {
		endDate = time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
	}

	queryEnd := endDate.Add(24 * time.Hour)
	var attendances []models.Attendance
	s.db.Where("employee_id = ? AND type = ? AND timestamp >= ? AND timestamp < ?",
		emp.ID, models.CheckIn, startDate, queryEnd).
		Order("timestamp ASC").
		Find(&attendances)

	workStart := s.getWorkStartTime()
	seenDates := make(map[string]bool)
	daysPresent := 0
	daysLate := 0

	for _, att := range attendances {
		dayKey := att.Timestamp.Format("2006-01-02")
		if seenDates[dayKey] {
			continue
		}
		seenDates[dayKey] = true
		daysPresent++
		hhmm := att.Timestamp.Format("15:04")
		if hhmm > workStart {
			daysLate++
		}
	}

	salType := emp.SalaryType
	if salType == "" {
		salType = models.SalaryMonthly
	}

	var calcBase float64
	switch salType {
	case models.SalaryDaily:
		// Harian: dibayar murni per hari hadir × tarif harian
		calcBase = float64(daysPresent) * emp.BaseSalary
	case models.SalaryWeekly:
		// Mingguan: tarif mingguan (jika rentang > 10 hari, hitung kelipatan minggu penuh/proporsional)
		totalRangeDays := int(endDate.Sub(startDate).Hours()/24) + 1
		weeks := 1.0
		if totalRangeDays >= 12 {
			weeks = float64(totalRangeDays) / 7.0
		}
		calcBase = emp.BaseSalary * weeks
	default:
		// Bulanan: gaji pokok bulanan tetap
		calcBase = emp.BaseSalary
	}

	suggestedLateDed := float64(daysLate) * emp.LateDeduction
	// Untuk pekerja Harian, bila LateDeduction diset 0 maka potongan otomatis 0
	netSuggested := calcBase - suggestedLateDed
	if netSuggested < 0 {
		netSuggested = 0
	}

	return &PayrollPreviewResult{
		EmployeeID:             emp.ID,
		UserID:                 user.ID,
		EmployeeCode:           emp.EmployeeCode,
		Name:                   emp.Name,
		Role:                   string(user.Role.Name),
		Position:               emp.Position,
		SalaryType:             salType,
		UnitSalaryRate:         emp.BaseSalary,
		LateDeductionRate:      emp.LateDeduction,
		PeriodStart:            startDate.Format("2006-01-02"),
		PeriodEnd:              endDate.Format("2006-01-02"),
		WorkStartTime:          workStart,
		DaysPresent:            daysPresent,
		DaysOnTime:             daysPresent - daysLate,
		DaysLate:               daysLate,
		CalculatedBaseSalary:   calcBase,
		SuggestedLateDeduction: suggestedLateDed,
		SuggestedNetSalary:     netSuggested,
	}, nil
}

func (s *PayrollService) Create(in CreatePayrollInput) (*models.Payroll, error) {
	now := time.Now()
	if in.Month < 1 || in.Month > 12 {
		in.Month = int(now.Month())
	}
	if in.Year < 2020 {
		in.Year = now.Year()
	}

	var emp models.Employee
	if in.EmployeeID > 0 {
		if err := s.db.Preload("User.Role").First(&emp, in.EmployeeID).Error; err != nil {
			return nil, errors.New("karyawan tidak ditemukan")
		}
		if emp.User.Role.Name == models.RoleOwner {
			return nil, errors.New("akun Owner tidak dapat diterbitkan slip gaji")
		}
	} else if in.UserID > 0 {
		var u models.User
		if err := s.db.Preload("Role").First(&u, in.UserID).Error; err != nil {
			return nil, errors.New("user tidak ditemukan")
		}
		if u.Role.Name == models.RoleOwner {
			return nil, errors.New("akun Owner tidak dapat diterbitkan slip gaji")
		}
		if err := s.db.Where("user_id = ?", in.UserID).First(&emp).Error; err != nil {
			emp = models.Employee{
				UserID:       u.ID,
				EmployeeCode: fmt.Sprintf("EMP-%03d", u.ID),
				Name:         u.Name,
				SalaryType:   normalizeSalaryType(in.PayType),
				BaseSalary:   in.BaseSalary,
			}
			s.db.Create(&emp)
		}
	} else {
		return nil, errors.New("karyawan wajib dipilih")
	}

	payType := emp.SalaryType
	if strings.TrimSpace(in.PayType) != "" {
		payType = normalizeSalaryType(in.PayType)
	}
	if payType == "" {
		payType = models.SalaryMonthly
	}

	baseSalary := in.BaseSalary
	if baseSalary < 0 {
		baseSalary = 0
	}
	bonus := in.Bonus
	if bonus < 0 {
		bonus = 0
	}

	var totalDeduction float64
	var deds []models.PayrollDeduction
	for _, d := range in.Deductions {
		if d.Amount <= 0 {
			continue
		}
		dtype := d.Type
		if dtype == "" {
			dtype = models.DeductionManual
		}
		totalDeduction += d.Amount
		deds = append(deds, models.PayrollDeduction{
			Type:   dtype,
			Amount: d.Amount,
			Reason: d.Reason,
		})
	}

	netSalary := (baseSalary + bonus) - totalDeduction
	if netSalary < 0 {
		netSalary = 0
	}

	payStatus := strings.ToUpper(strings.TrimSpace(in.PaymentStatus))
	if payStatus != "PENDING" {
		payStatus = "PAID"
	}

	pStart := strings.TrimSpace(in.PeriodStart)
	pEnd := strings.TrimSpace(in.PeriodEnd)
	if pStart != "" {
		if parsed, err := time.Parse("2006-01-02", pStart); err == nil {
			in.Month = int(parsed.Month())
			in.Year = parsed.Year()
		}
	}

	payroll := models.Payroll{
		EmployeeID:     emp.ID,
		PayType:        payType,
		PeriodStart:    pStart,
		PeriodEnd:      pEnd,
		DaysPresent:    in.DaysPresent,
		DaysLate:       in.DaysLate,
		Month:          in.Month,
		Year:           in.Year,
		BaseSalary:     baseSalary,
		Bonus:          bonus,
		TotalDeduction: totalDeduction,
		NetSalary:      netSalary,
		PaymentStatus:  payStatus,
		Note:           in.Note,
		Deductions:     deds,
	}

	err := s.db.Transaction(func(tx *gorm.DB) error {
		var existingCount int64
		if pStart != "" && pEnd != "" {
			tx.Model(&models.Payroll{}).
				Where("employee_id = ? AND period_start = ? AND period_end = ?", emp.ID, pStart, pEnd).
				Count(&existingCount)
			if existingCount > 0 {
				return fmt.Errorf("slip gaji untuk karyawan ini pada periode %s s/d %s sudah pernah diterbitkan", pStart, pEnd)
			}
		} else if payType == models.SalaryMonthly {
			tx.Model(&models.Payroll{}).
				Where("employee_id = ? AND month = ? AND year = ? AND pay_type = 'MONTHLY'", emp.ID, in.Month, in.Year).
				Count(&existingCount)
			if existingCount > 0 {
				return errors.New("slip gaji bulanan untuk karyawan ini pada bulan dan tahun tersebut sudah pernah diterbitkan")
			}
		}
		return tx.Create(&payroll).Error
	})
	if err != nil {
		return nil, err
	}

	s.db.Preload("Employee").Preload("Employee.User").Preload("Employee.User.Role").Preload("Deductions").First(&payroll, payroll.ID)
	return &payroll, nil
}

func (s *PayrollService) Delete(id uint) error {
	return s.db.Transaction(func(tx *gorm.DB) error {
		tx.Where("payroll_id = ?", id).Delete(&models.PayrollDeduction{})
		return tx.Delete(&models.Payroll{}, id).Error
	})
}
