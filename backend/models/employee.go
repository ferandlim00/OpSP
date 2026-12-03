package models

import "gorm.io/gorm"

type SalaryType string

const (
	SalaryDaily   SalaryType = "DAILY"   // Harian (dibayar per hari masuk kerja)
	SalaryWeekly  SalaryType = "WEEKLY"  // Mingguan
	SalaryMonthly SalaryType = "MONTHLY" // Bulanan
)

type Employee struct {
	gorm.Model
	UserID        uint       `gorm:"uniqueIndex;not null" json:"user_id"`
	EmployeeCode  string     `gorm:"uniqueIndex;not null" json:"employee_code"`
	Name          string     `gorm:"not null" json:"name"`
	Position      string     `gorm:"size:100;default:''" json:"position"`          // Contoh: Supir, Teknisi, Staf Gudang, Kasir
	SalaryType    SalaryType `gorm:"size:20;default:'MONTHLY'" json:"salary_type"` // DAILY, WEEKLY, MONTHLY
	BaseSalary    float64    `gorm:"default:0" json:"base_salary"`                 // Tarif per Hari / per Minggu / per Bulan sesuai SalaryType
	LateDeduction float64    `gorm:"default:0" json:"late_deduction"`              // Potongan terlambat per kejadian (Harian default 0)
	Phone         string     `json:"phone"`
	Address       string     `gorm:"type:text" json:"address"`

	// Relasi
	User        User         `gorm:"foreignKey:UserID" json:"user,omitempty"`
	Attendances []Attendance `gorm:"foreignKey:EmployeeID" json:"-"`
}
