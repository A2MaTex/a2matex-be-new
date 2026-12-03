# Baseline — trạng thái trước feature 002

**Ghi ngày**: 2026-12-03 · **Nhánh**: `deploy` · **Commit nền**: `022317a`

Chỉ đọc, không sửa gì. Tồn tại để sau này phân biệt được thay đổi nào là của feature này
và thay đổi nào vốn đã có — câu hỏi luôn xuất hiện khi một lần triển khai hỏng.

---

## `deploy/docker-compose.prod.yaml` — 11 service

| Dòng | Service | Số phận |
| --- | --- | --- |
| 17 | `redis` | giữ |
| 43 | `kafka` | **gỡ** |
| 93 | `kafka-init` | **gỡ** |
| 130 | `migrate` | giữ |
| 144 | `app` | giữ |
| 167 | `cron` | **gỡ** |
| 204 | `consumer` | **gỡ** |
| 241 | `kafka-ui` | **gỡ** |
| 264 | `caddy` | giữ |
| 296 | `seed-roles` | giữ |
| 307 | `seed-permissions` | giữ |

**Volume**: `redis-data` (322), `caddy-data` (323), `caddy-config` (324), `kafka-data` (325 — **gỡ**)

**Networks**: `backend` (328), `edge` (330)

### 9 `container_name`, tất cả tiền tố `a2matex-`

| Dòng | Tên | Sau T011 |
| --- | --- | --- |
| 19 | `a2matex-redis` | `a2matex-new-redis` |
| 45 | `a2matex-kafka` | — gỡ |
| 95 | `a2matex-kafka-init` | — gỡ |
| 132 | `a2matex-migrate` | `a2matex-new-migrate` |
| 146 | `a2matex-app` | `a2matex-new-app` |
| 169 | `a2matex-cron` | — gỡ |
| 206 | `a2matex-consumer` | — gỡ |
| 243 | `a2matex-kafka-ui` | — gỡ |
| 266 | `a2matex-caddy` | `a2matex-new-caddy` |

`seed-roles` và `seed-permissions` **không khai** `container_name` — chúng chạy qua
`compose run --rm` nên tên là tạm.

### Sau feature này

6 service khai báo, trong đó:

| Số | Loại | Service |
| --- | --- | --- |
| 3 | `restart: unless-stopped`, không profile → **chạy thường trực** | `redis`, `app`, `caddy` |
| 1 | `restart: 'no'`, không profile → chạy một lần rồi thoát | `migrate` |
| 2 | `profiles: ['seed']` → **chỉ chạy khi gọi đích danh** | `seed-roles`, `seed-permissions` |

---

## `deploy/vps-deploy.sh` — 3 vị trí hardcode `a2matex-*`

| Dòng | Nội dung | Hỏng thế nào nếu bỏ sót |
| --- | --- | --- |
| 103 | `for container in a2matex-kafka a2matex-app a2matex-cron a2matex-consumer` | Vòng lặp chờ container đã gỡ → treo tới hết `HEALTH_TIMEOUT` rồi báo đỏ, **sau khi phiên bản mới đã lên thành công** |
| 113 | `docker logs --tail 50 a2matex-migrate` | Khi chẩn đoán lỗi, in log của một container không tồn tại → mất đúng thông tin cần nhất |
| 130 | `docker inspect --format '{{.LogPath}}' a2matex-app` | Việc thu log **âm thầm ngừng**; triển khai vẫn xanh |

Ngoài ra dòng 12: `APP_DIR="${APP_DIR:-/opt/a2matex}"`

**Hai khối Kafka sẽ gỡ**: dòng 72–82 (`Starting Kafka broker`), dòng 84–90
(`Provisioning Kafka topics`).

**Khối giữ nguyên**: dòng 61–70 (`migrate` + khôi phục ghim ảnh khi thất bại),
dòng 126–139 (làm mới đường dẫn thu log), dòng 141–153 (dọn ảnh cũ).

---

## `.github/workflows/deploy.yml` — trạng thái nguy hiểm

| Dòng | Nội dung |
| --- | --- |
| 10–16 | Chỉ `workflow_dispatch`. Trigger `push` **đã bị gỡ có chủ đích** |
| 24 | `APP_DIR: /opt/a2matex` ← **VPS production đang sống của `a2matex-be`** |
| 121–129 | Step `Copy deploy files to VPS` chạy `rsync -az --delete` |
| 131–144 | Step `Run deploy script on VPS` — chạy **sau** rsync |

**Không có step kiểm tra máy đích nào.** Thao tác ghi đầu tiên là dòng 127, và nó xảy ra
trước khi bất cứ mã nào của repo này chạy trên máy đích.

---

## `.env.production.example` — 9 giá trị giữ chỗ

| Dòng | Biến | Ghi chú |
| --- | --- | --- |
| 30 | `POSTGRES_HOST` | |
| 33 | `POSTGRES_PASSWORD` | |
| 35 | `DATABASE_URL` | đã có `sslmode=require` |
| 66 | `REDIS_PASSWORD` | |
| 78 | `ADMIN_PASSWORD` | |
| 92 | `OAUTH_REDIRECT_URI_ALLOWLIST` | |
| 143 | `KAFKA_UI_USER` | **gỡ ở T016** |
| 149 | `KAFKA_UI_PASSWORD_HASH` | **gỡ ở T016** |

`deploy/vps-deploy.sh` dòng 30 dừng triển khai nếu còn **bất kỳ** chuỗi `CHANGE_ME` nào.
Hai dòng cuối là lý do việc cắt Kafka là **điều kiện chặn**, không phải việc dọn dẹp.

---

## `src/` — một hàm duy nhất phải đổi

`src/seed/create-permissions.ts` dòng 162–187, `getAdminSeedContext`:

- dòng 163 `prisma.role.findFirstOrThrow` — tìm vai trò quản trị
- dòng 170 `prisma.userRole.findFirstOrThrow` — tìm tài khoản mang vai trò đó

Cả hai **ném lỗi** trên cơ sở dữ liệu chưa khởi tạo. Khuôn mẫu đúng đã có sẵn trong cùng
file, dòng 280–287 (`syncSelfServicePermissions`): `if (!role) { console.warn(...); return; }`

---

## Tài liệu

`docs/` **không tồn tại**. Hai tài liệu triển khai của `a2matex-be` không được mang sang.

---

## Cổng chất lượng tại thời điểm bắt đầu

Chạy ngày 2026-12-03, trước khi sửa gì:

| Lệnh | Kết quả |
| --- | --- |
| `npm run lint` | xanh — chỉ còn warning có sẵn từ base (`no-constant-condition`, `no-misused-spread`) |
| `npm test` | 1/1 pass |
| `npm run build` | exit 0 |

Đây là mốc so sánh cho T020.
