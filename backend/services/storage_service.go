package services

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"backend/config"
	"backend/utils"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

// Storage adalah kontrak penyimpanan file (mendukung LocalStorage maupun Cloudflare R2Storage).
type Storage interface {
	Save(c *fiber.Ctx, file *multipart.FileHeader, folder string) (string, error)
	Delete(fileURL string) error
}

// NewStorageFromConfig otomatis memilih Cloudflare R2 jika STORAGE_DRIVER=r2 dan kredensial lengkap,
// atau fallback ke LocalStorage (./uploads) secara aman.
func NewStorageFromConfig(cfg *config.Config) Storage {
	if strings.EqualFold(strings.TrimSpace(cfg.StorageDriver), "r2") &&
		cfg.R2AccountID != "" &&
		cfg.R2AccessKeyID != "" &&
		cfg.R2SecretAccessKey != "" &&
		cfg.R2BucketName != "" &&
		cfg.R2PublicURL != "" {
		fmt.Printf("☁️  Storage aktif: Cloudflare R2 (bucket: %s)\n", cfg.R2BucketName)
		return NewR2Storage(
			cfg.R2AccountID,
			cfg.R2AccessKeyID,
			cfg.R2SecretAccessKey,
			cfg.R2BucketName,
			cfg.R2PublicURL,
		)
	}
	fmt.Println("💾 Storage aktif: Local Disk (./uploads)")
	return NewLocalStorage("./uploads", "/uploads")
}

const (
	MaxImageSize  = 5 * 1024 * 1024 // Maksimal 5 MB per foto
	MinImageSize  = 64              // Minimal 64 byte
	MaxImageDimPx = 8192            // Maksimal resolusi 8192x8192 px (mencegah decompression bomb)
)

var allowedImageExt = map[string]bool{".jpg": true, ".jpeg": true, ".png": true, ".webp": true}
var allowedImageMime = map[string]bool{
	"image/jpeg": true,
	"image/png":  true,
	"image/webp": true,
}

// ValidateImage memastikan file adalah gambar asli (cek nama file, ekstensi tunggal, ukuran, magic bytes MIME, dan dimensi struktur gambar)
func ValidateImage(file *multipart.FileHeader) error {
	if file == nil {
		return errors.New("file foto tidak ditemukan")
	}

	cleanName := filepath.Base(strings.TrimSpace(file.Filename))
	if strings.Contains(file.Filename, "..") || strings.Contains(file.Filename, "\x00") {
		return errors.New("nama file mengandung karakter terlarang")
	}
	if utils.HasDangerousDoubleExtension(cleanName) {
		return fmt.Errorf("file %s ditolak karena memiliki ekstensi ganda yang mencurigakan", cleanName)
	}

	ext := strings.ToLower(filepath.Ext(cleanName))
	if !allowedImageExt[ext] {
		return fmt.Errorf("file %s bukan gambar yang didukung (hanya jpg, jpeg, png, webp)", cleanName)
	}
	if file.Size < MinImageSize {
		return fmt.Errorf("file %s terlalu kecil atau rusak", cleanName)
	}
	if file.Size > MaxImageSize {
		return fmt.Errorf("ukuran file %s (%.2f MB) melebihi batas maksimal 5 MB per foto", cleanName, float64(file.Size)/(1024*1024))
	}

	f, err := file.Open()
	if err != nil {
		return fmt.Errorf("gagal membuka file %s untuk verifikasi keamanan", cleanName)
	}
	defer f.Close()

	headerBuf := make([]byte, 65536)
	n, err := f.Read(headerBuf)
	if err != nil && !errors.Is(err, io.EOF) {
		return fmt.Errorf("gagal membaca header file %s", cleanName)
	}
	headerSlice := headerBuf[:n]

	detectedMime := http.DetectContentType(headerSlice)
	if !allowedImageMime[detectedMime] {
		return fmt.Errorf("konten file %s ditolak (terdeteksi sebagai %s, wajib gambar asli jpg/png/webp)", cleanName, detectedMime)
	}

	if detectedMime == "image/jpeg" || detectedMime == "image/png" {
		if _, err := f.Seek(0, io.SeekStart); err == nil {
			cfg, _, decErr := image.DecodeConfig(f)
			if decErr != nil {
				return fmt.Errorf("struktur gambar %s rusak atau tidak valid", cleanName)
			}
			if cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width > MaxImageDimPx || cfg.Height > MaxImageDimPx {
				return fmt.Errorf("dimensi gambar %s (%dx%d px) melebihi batas aman (%dx%d px)", cleanName, cfg.Width, cfg.Height, MaxImageDimPx, MaxImageDimPx)
			}
		} else {
			cfg, _, decErr := image.DecodeConfig(bytes.NewReader(headerSlice))
			if decErr == nil && (cfg.Width > MaxImageDimPx || cfg.Height > MaxImageDimPx) {
				return fmt.Errorf("dimensi gambar %s melebihi batas aman", cleanName)
			}
		}
	} else if detectedMime == "image/webp" {
		if len(headerSlice) < 12 || string(headerSlice[0:4]) != "RIFF" || string(headerSlice[8:12]) != "WEBP" {
			return fmt.Errorf("struktur header WebP pada file %s tidak valid", cleanName)
		}
	}

	return nil
}

// ─────────────────────────────────────────────
// 1. LocalStorage — simpan file di disk server
// ─────────────────────────────────────────────
type LocalStorage struct {
	BaseDir   string
	PublicURL string
}

func NewLocalStorage(baseDir, publicURL string) *LocalStorage {
	return &LocalStorage{BaseDir: baseDir, PublicURL: publicURL}
}

func (s *LocalStorage) Save(c *fiber.Ctx, file *multipart.FileHeader, folder string) (string, error) {
	if err := ValidateImage(file); err != nil {
		return "", err
	}

	cleanFolder := filepath.Clean(folder)
	if strings.Contains(cleanFolder, "..") || strings.HasPrefix(cleanFolder, "/") || strings.HasPrefix(cleanFolder, "\\") {
		return "", errors.New("nama folder penyimpanan tidak valid")
	}

	dir := filepath.Join(s.BaseDir, cleanFolder)
	if err := os.MkdirAll(dir, 0750); err != nil {
		return "", errors.New("gagal menyiapkan folder upload")
	}

	ext := strings.ToLower(filepath.Ext(file.Filename))
	name := fmt.Sprintf("%s-%s%s", time.Now().Format("20060102"), uuid.NewString(), ext)
	fullPath := filepath.Join(dir, name)

	if err := c.SaveFile(file, fullPath); err != nil {
		return "", errors.New("gagal menyimpan file")
	}
	_ = os.Chmod(fullPath, 0640)

	return fmt.Sprintf("%s/%s/%s", s.PublicURL, cleanFolder, name), nil
}

func (s *LocalStorage) Delete(fileURL string) error {
	if !strings.HasPrefix(fileURL, s.PublicURL+"/") {
		return nil
	}
	rel := strings.TrimPrefix(fileURL, s.PublicURL+"/")
	if strings.Contains(rel, "..") || strings.Contains(rel, "\x00") {
		return errors.New("path file tidak valid")
	}
	err := os.Remove(filepath.Join(s.BaseDir, filepath.FromSlash(rel)))
	if err != nil && !os.IsNotExist(err) {
		return err
	}
	return nil
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. R2Storage — Simpan & Hapus Foto di Cloudflare R2 (S3 SigV4 Native Go)
// ─────────────────────────────────────────────────────────────────────────────
type R2Storage struct {
	AccountID       string
	AccessKeyID     string
	SecretAccessKey string
	BucketName      string
	PublicURL       string // contoh: https://cdn.tokopropertianda.com atau https://pub-xxx.r2.dev
	httpClient      *http.Client
}

func NewR2Storage(accountID, accessKey, secretKey, bucket, publicURL string) *R2Storage {
	return &R2Storage{
		AccountID:       strings.TrimSpace(accountID),
		AccessKeyID:     strings.TrimSpace(accessKey),
		SecretAccessKey: strings.TrimSpace(secretKey),
		BucketName:      strings.TrimSpace(bucket),
		PublicURL:       strings.TrimRight(strings.TrimSpace(publicURL), "/"),
		httpClient:      &http.Client{Timeout: 30 * time.Second},
	}
}

func hmacSHA256(key []byte, data string) []byte {
	h := hmac.New(sha256.New, key)
	h.Write([]byte(data))
	return h.Sum(nil)
}

func sha256Hex(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

func (r *R2Storage) signAndDo(method, objectKey, contentType string, body []byte) error {
	host := fmt.Sprintf("%s.r2.cloudflarestorage.com", r.AccountID)
	canonicalURI := fmt.Sprintf("/%s/%s", r.BucketName, strings.TrimLeft(objectKey, "/"))
	endpoint := fmt.Sprintf("https://%s%s", host, canonicalURI)

	nowUTC := time.Now().UTC()
	amzDate := nowUTC.Format("20060102T150405Z")
	dateStamp := nowUTC.Format("20060102")
	payloadHash := sha256Hex(body)

	var canonicalHeaders, signedHeaders string
	if contentType != "" {
		canonicalHeaders = fmt.Sprintf(
			"content-type:%s\nhost:%s\nx-amz-content-sha256:%s\nx-amz-date:%s\n",
			contentType, host, payloadHash, amzDate,
		)
		signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date"
	} else {
		canonicalHeaders = fmt.Sprintf(
			"host:%s\nx-amz-content-sha256:%s\nx-amz-date:%s\n",
			host, payloadHash, amzDate,
		)
		signedHeaders = "host;x-amz-content-sha256;x-amz-date"
	}

	canonicalReq := strings.Join([]string{
		method,
		canonicalURI,
		"",
		canonicalHeaders,
		signedHeaders,
		payloadHash,
	}, "\n")

	credScope := fmt.Sprintf("%s/auto/s3/aws4_request", dateStamp)
	stringToSign := strings.Join([]string{
		"AWS4-HMAC-SHA256",
		amzDate,
		credScope,
		sha256Hex([]byte(canonicalReq)),
	}, "\n")

	kDate := hmacSHA256([]byte("AWS4"+r.SecretAccessKey), dateStamp)
	kRegion := hmacSHA256(kDate, "auto")
	kService := hmacSHA256(kRegion, "s3")
	kSigning := hmacSHA256(kService, "aws4_request")
	signature := hex.EncodeToString(hmacSHA256(kSigning, stringToSign))

	authHeader := fmt.Sprintf(
		"AWS4-HMAC-SHA256 Credential=%s/%s, SignedHeaders=%s, Signature=%s",
		r.AccessKeyID, credScope, signedHeaders, signature,
	)

	req, err := http.NewRequest(method, endpoint, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Host", host)
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	req.Header.Set("X-Amz-Content-Sha256", payloadHash)
	req.Header.Set("X-Amz-Date", amzDate)
	req.Header.Set("Authorization", authHeader)

	resp, err := r.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("gagal menghubungi Cloudflare R2: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 300 {
		respBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 1024))
		return fmt.Errorf("Cloudflare R2 menolak operasi (%d): %s", resp.StatusCode, string(respBytes))
	}
	return nil
}

func (r *R2Storage) Save(_ *fiber.Ctx, file *multipart.FileHeader, folder string) (string, error) {
	if err := ValidateImage(file); err != nil {
		return "", err
	}

	cleanFolder := strings.Trim(filepath.ToSlash(filepath.Clean(folder)), "/")
	if strings.Contains(cleanFolder, "..") {
		return "", errors.New("nama folder tidak valid")
	}

	f, err := file.Open()
	if err != nil {
		return "", errors.New("gagal membuka file upload")
	}
	defer f.Close()

	data, err := io.ReadAll(io.LimitReader(f, MaxImageSize+1))
	if err != nil {
		return "", errors.New("gagal membaca isi file upload")
	}

	mimeType := http.DetectContentType(data)
	ext := strings.ToLower(filepath.Ext(file.Filename))
	objectKey := fmt.Sprintf("%s/%s-%s%s", cleanFolder, time.Now().Format("20060102"), uuid.NewString(), ext)

	if err := r.signAndDo(http.MethodPut, objectKey, mimeType, data); err != nil {
		return "", err
	}

	return fmt.Sprintf("%s/%s", r.PublicURL, objectKey), nil
}

func (r *R2Storage) Delete(fileURL string) error {
	prefix := r.PublicURL + "/"
	if !strings.HasPrefix(fileURL, prefix) {
		return nil
	}
	objectKey := strings.TrimPrefix(fileURL, prefix)
	if objectKey == "" || strings.Contains(objectKey, "..") {
		return nil
	}
	return r.signAndDo(http.MethodDelete, objectKey, "", nil)
}
