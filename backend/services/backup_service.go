package services

import (
	"bytes"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"regexp"
	"strings"
	"time"

	"gorm.io/gorm"
)

type BackupService struct {
	db     *gorm.DB
	dbName string
}

func NewBackupService(db *gorm.DB, dbName string) *BackupService {
	return &BackupService{db: db, dbName: dbName}
}

var backupTableNameRegex = regexp.MustCompile(`^[a-zA-Z0-9_]+$`)

func escapeMySQLString(s string) string {
	var b strings.Builder
	b.Grow(len(s) + 8)
	b.WriteByte('\'')
	for i := 0; i < len(s); i++ {
		switch s[i] {
		case 0:
			b.WriteString(`\0`)
		case '\n':
			b.WriteString(`\n`)
		case '\r':
			b.WriteString(`\r`)
		case '\\':
			b.WriteString(`\\`)
		case '\'':
			b.WriteString(`\'`)
		case '"':
			b.WriteString(`\"`)
		case '\x1a':
			b.WriteString(`\Z`)
		default:
			b.WriteByte(s[i])
		}
	}
	b.WriteByte('\'')
	return b.String()
}

func formatSQLValue(v interface{}) string {
	if v == nil {
		return "NULL"
	}
	switch val := v.(type) {
	case []byte:
		return escapeMySQLString(string(val))
	case string:
		return escapeMySQLString(val)
	case time.Time:
		return escapeMySQLString(val.Format("2006-01-02 15:04:05"))
	case bool:
		if val {
			return "1"
		}
		return "0"
	case int, int8, int16, int32, int64, uint, uint8, uint16, uint32, uint64:
		return fmt.Sprintf("%d", val)
	case float32, float64:
		return fmt.Sprintf("%v", val)
	default:
		return escapeMySQLString(fmt.Sprintf("%v", val))
	}
}

// ExportSQL mengekspor seluruh isi tabel database menjadi file .sql standar MySQL/MariaDB
func (s *BackupService) ExportSQL() ([]byte, string, error) {
	sqlDB, err := s.db.DB()
	if err != nil {
		return nil, "", fmt.Errorf("gagal mengakses koneksi database: %w", err)
	}

	var tables []string
	rows, err := sqlDB.Query("SHOW TABLES")
	if err != nil {
		return nil, "", fmt.Errorf("gagal membaca daftar tabel: %w", err)
	}
	for rows.Next() {
		var tbl string
		if err := rows.Scan(&tbl); err == nil && backupTableNameRegex.MatchString(tbl) {
			tables = append(tables, tbl)
		}
	}
	rows.Close()

	var buf bytes.Buffer
	buf.WriteString("-- ============================================================\n")
	buf.WriteString("-- SIM-ICO (PT. ICO PELOPOR INDONESIA) — Database Backup (.sql)\n")
	buf.WriteString(fmt.Sprintf("-- Database : %s\n", s.dbName))
	buf.WriteString(fmt.Sprintf("-- Exported : %s\n", time.Now().Format("2006-01-02 15:04:05")))
	buf.WriteString("-- ============================================================\n\n")
	buf.WriteString("SET NAMES utf8mb4;\n")
	buf.WriteString("SET FOREIGN_KEY_CHECKS = 0;\n")
	buf.WriteString("SET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';\n\n")

	for _, tbl := range tables {
		// 1. Ambil definisi CREATE TABLE agar backup lengkap struktur + data
		var tblName, createDDL string
		if err := sqlDB.QueryRow(fmt.Sprintf("SHOW CREATE TABLE `%s`", tbl)).Scan(&tblName, &createDDL); err == nil {
			buf.WriteString(fmt.Sprintf("-- Struktur tabel `%s`\n", tbl))
			buf.WriteString(fmt.Sprintf("DROP TABLE IF EXISTS `%s`;\n", tbl))
			buf.WriteString(createDDL + ";\n\n")
		} else {
			buf.WriteString(fmt.Sprintf("TRUNCATE TABLE `%s`;\n", tbl))
		}

		// 2. Ambil seluruh baris data
		dataRows, err := sqlDB.Query(fmt.Sprintf("SELECT * FROM `%s`", tbl))
		if err != nil {
			continue
		}

		cols, err := dataRows.Columns()
		if err != nil || len(cols) == 0 {
			dataRows.Close()
			continue
		}

		colHeaders := make([]string, len(cols))
		for i, c := range cols {
			colHeaders[i] = fmt.Sprintf("`%s`", c)
		}
		insertPrefix := fmt.Sprintf("INSERT INTO `%s` (%s) VALUES ", tbl, strings.Join(colHeaders, ", "))

		rawVals := make([]interface{}, len(cols))
		scanArgs := make([]interface{}, len(cols))
		for i := range rawVals {
			scanArgs[i] = &rawVals[i]
		}

		rowCount := 0
		for dataRows.Next() {
			if err := dataRows.Scan(scanArgs...); err != nil {
				continue
			}
			formatted := make([]string, len(cols))
			for i, v := range rawVals {
				if v == nil {
					formatted[i] = "NULL"
				} else if ns, ok := v.(sql.RawBytes); ok {
					formatted[i] = escapeMySQLString(string(ns))
				} else {
					formatted[i] = formatSQLValue(v)
				}
			}
			buf.WriteString(insertPrefix)
			buf.WriteByte('(')
			buf.WriteString(strings.Join(formatted, ", "))
			buf.WriteString(");\n")
			rowCount++
		}
		dataRows.Close()

		if rowCount > 0 {
			buf.WriteByte('\n')
		}
	}

	buf.WriteString("SET FOREIGN_KEY_CHECKS = 1;\n")
	filename := fmt.Sprintf("backup_database_%s.sql", time.Now().Format("20060102_150405"))
	return buf.Bytes(), filename, nil
}

// SplitSQLStatements memecah isi file .sql menjadi pernyataan SQL individual secara aman
// dengan menghormati string literal ('...'), escape (\'), dan komentar (-- / /* ... */).
func SplitSQLStatements(sqlContent string) []string {
	var statements []string
	var cur strings.Builder

	inSingleQuote := false
	inDoubleQuote := false
	inBacktick := false
	inLineComment := false
	inBlockComment := false

	n := len(sqlContent)
	for i := 0; i < n; i++ {
		ch := sqlContent[i]
		var next byte
		if i+1 < n {
			next = sqlContent[i+1]
		}

		if inLineComment {
			if ch == '\n' {
				inLineComment = false
			}
			continue
		}
		if inBlockComment {
			if ch == '*' && next == '/' {
				inBlockComment = false
				i++
			}
			continue
		}

		if !inSingleQuote && !inDoubleQuote && !inBacktick {
			if ch == '-' && next == '-' && (i+2 >= n || sqlContent[i+2] == ' ' || sqlContent[i+2] == '\t' || sqlContent[i+2] == '\r' || sqlContent[i+2] == '\n') {
				inLineComment = true
				i++
				continue
			}
			if ch == '#' {
				inLineComment = true
				continue
			}
			if ch == '/' && next == '*' {
				// Abaikan komentar blok biasa maupun conditional MySQL /*! ... */ agar kompatibel lintas versi MySQL/MariaDB
				inBlockComment = true
				i++
				continue
			}
		}

		if ch == '\'' && !inDoubleQuote && !inBacktick {
			if inSingleQuote {
				if next == '\'' {
					cur.WriteByte(ch)
					cur.WriteByte(next)
					i++
					continue
				}
				// Cek apakah di-escape dengan backslash ganjil di belakangnya
				bsCount := 0
				for j := i - 1; j >= 0 && sqlContent[j] == '\\'; j-- {
					bsCount++
				}
				if bsCount%2 == 0 {
					inSingleQuote = false
				}
			} else {
				inSingleQuote = true
			}
			cur.WriteByte(ch)
			continue
		}

		if ch == '"' && !inSingleQuote && !inBacktick {
			bsCount := 0
			for j := i - 1; j >= 0 && sqlContent[j] == '\\'; j-- {
				bsCount++
			}
			if bsCount%2 == 0 {
				inDoubleQuote = !inDoubleQuote
			}
			cur.WriteByte(ch)
			continue
		}

		if ch == '`' && !inSingleQuote && !inDoubleQuote {
			inBacktick = !inBacktick
			cur.WriteByte(ch)
			continue
		}

		if ch == ';' && !inSingleQuote && !inDoubleQuote && !inBacktick {
			stmt := strings.TrimSpace(cur.String())
			if stmt != "" {
				statements = append(statements, stmt)
			}
			cur.Reset()
			continue
		}

		cur.WriteByte(ch)
	}

	if last := strings.TrimSpace(cur.String()); last != "" {
		statements = append(statements, last)
	}
	return statements
}

// RestoreSQL memuat dan menjalankan file .sql backup ke dalam database aktif
func (s *BackupService) RestoreSQL(r io.Reader) (int, error) {
	rawBytes, err := io.ReadAll(io.LimitReader(r, 25*1024*1024+1))
	if err != nil {
		return 0, fmt.Errorf("gagal membaca file backup: %w", err)
	}
	if len(rawBytes) == 0 {
		return 0, errors.New("file backup .sql kosong")
	}
	if len(rawBytes) > 25*1024*1024 {
		return 0, errors.New("ukuran file backup melebihi batas maksimal 25 MB")
	}

	content := strings.TrimPrefix(string(rawBytes), "\xef\xbb\xbf") // Hapus UTF-8 BOM jika ada
	stmts := SplitSQLStatements(content)
	if len(stmts) == 0 {
		return 0, errors.New("tidak ditemukan perintah SQL yang valid di dalam file backup")
	}

	sqlDB, err := s.db.DB()
	if err != nil {
		return 0, fmt.Errorf("gagal mengakses koneksi database: %w", err)
	}

	// Nonaktifkan FK checks dan pakai alter_algorithm='COPY' untuk mencegah error MariaDB/MySQL
	_, _ = sqlDB.Exec("SET FOREIGN_KEY_CHECKS = 0")
	_, _ = sqlDB.Exec("SET SESSION alter_algorithm = 'COPY'")
	defer func() {
		_, _ = sqlDB.Exec("SET FOREIGN_KEY_CHECKS = 1")
	}()

	executed := 0
	for idx, stmt := range stmts {
		upper := strings.ToUpper(strings.TrimSpace(stmt))
		// Tolak perintah berbahaya yang tidak seharusnya ada di file dump tabel aplikasi
		if strings.HasPrefix(upper, "CREATE USER") ||
			strings.HasPrefix(upper, "GRANT ") ||
			strings.HasPrefix(upper, "DROP DATABASE") ||
			strings.HasPrefix(upper, "CREATE DATABASE") ||
			strings.HasPrefix(upper, "SHUTDOWN") {
			return executed, fmt.Errorf("perintah SQL terlarang terdeteksi pada baris #%d", idx+1)
		}

		if _, err := sqlDB.Exec(stmt); err != nil {
			return executed, fmt.Errorf("gagal mengeksekusi SQL #%d: %v", idx+1, err)
		}
		executed++
	}

	return executed, nil
}
