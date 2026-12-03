package models

import "gorm.io/gorm"

type DeductionType string

const (
	DeductionAbsence DeductionType = "ABSENCE"
	DeductionManual  DeductionType = "MANUAL"
)

type Payroll struct {
	gorm.Model
	EmployeeID     uint       `gorm:"not null" json:"employee_id"`
	PayType        SalaryType `gorm:"size:20;default:'MONTHLY'" json:"pay_type"` // DAILY, WEEKLY, MONTHLY
	PeriodStart    string     `gorm:"size:20;default:''" json:"period_start"`    // YYYY-MM-DD
	PeriodEnd      string     `gorm:"size:20;default:''" json:"period_end"`      // YYYY-MM-DD
	DaysPresent    int        `gorm:"default:0" json:"days_present"`             // Jumlah hari hadir pada periode
	DaysLate       int        `gorm:"default:0" json:"days_late"`                // Jumlah hari terlambat pada periode
	Month          int        `gorm:"not null" json:"month"`
	Year           int        `gorm:"not null" json:"year"`
	BaseSalary     float64    `gorm:"not null" json:"base_salary"` // Gaji pokok / hasil kali hari kerja
	Bonus          float64    `gorm:"default:0" json:"bonus"`      // Uang lembur / makan / bonus
	TotalDeduction float64    `gorm:"default:0" json:"total_deduction"`
	NetSalary      float64    `gorm:"not null" json:"net_salary"`
	PaymentStatus  string     `gorm:"size:20;default:'PAID'" json:"payment_status"`
	Note           string     `gorm:"type:text" json:"note"`

	// Relasi
	Employee   Employee           `gorm:"foreignKey:EmployeeID" json:"employee,omitempty"`
	Deductions []PayrollDeduction `gorm:"foreignKey:PayrollID" json:"deductions,omitempty"`
}

type PayrollDeduction struct {
	gorm.Model
	PayrollID uint          `gorm:"not null" json:"payroll_id"`
	Type      DeductionType `gorm:"type:enum('ABSENCE','MANUAL');not null" json:"type"`
	Amount    float64       `gorm:"not null" json:"amount"`
	Reason    string        `gorm:"not null" json:"reason"`
}
