# a2matex-be-new

Base backend kế thừa từ `a2matex-be`: NestJS 11, Prisma 7 (PostgreSQL), Redis, Zod.

Feature đầu tiên — **xác thực theo lời mời** (`specs/001-auth-invite-only/`) — đã nằm trong
`src/routes/auth/` và `src/routes/user/`. Không có đăng ký công khai: admin cấp tài khoản theo
email, người dùng vào bằng email/mật khẩu, Google hoặc GitHub. Mọi thứ còn lại vẫn là nền hạ
tầng dùng chung.

## Những gì có sẵn

| Lớp                  | Nội dung                                                                                     |
| -------------------- | -------------------------------------------------------------------------------------------- |
| Request pipeline     | `AuthenticationGuard` + `AccessTokenGuard`, Zod validation pipe, transform/serialize interceptor, exception filters |
| Hạ tầng              | Prisma service, Redis cache provider, Kafka queue provider, S3 object storage provider, transaction context |
| Dịch vụ dùng chung   | token (JWT), hashing (bcrypt), email (Resend), key (AES-256-GCM), shared user/role repository |
| Logging              | `ContextLoggerService`, request log context (AsyncLocalStorage), trace id middleware           |
| Tiến trình           | API (`src/main.ts`), cron (`src/cron/main.ts`), queue consumer (`src/consumer/main.ts`)        |
| Schema               | 10 bảng định danh: User, Profile, UserIdentity, Device, RefreshToken, VerificationCode, Permission, Role, RolePermission, UserRole |
| Triển khai           | Dockerfile, `deploy/` (compose prod + Caddy + script VPS), `.github/workflows/deploy.yml`      |

Cron và consumer giữ nguyên khung chạy nhưng **danh sách job và handler đang rỗng** —
`src/cron/jobs/` và `src/consumer/handlers/` chờ feature đầu tiên.

## Phát triển cục bộ

```bash
npm install
cp .env.example .env            # rồi điền giá trị
npm run compose-up              # postgres + redis + kafka + kafka ui
npm run prisma:generate
npm run prisma:migrate:deploy
npm run seed:roles               # tạo Organization khởi đầu + 2 vai trò + admin đầu tiên
npm run seed:permissions
npm run start:dev               # API trên PORT (9999)
npm run start:cron:dev          # cron trên CRON_PORT (9998), terminal thứ hai
npm run start:consumer:dev      # consumer, health trên QUEUE_CONSUMER_PORT (9997)
```

Ba tiến trình đọc cùng một `.env` và dùng các cổng khác nhau nên chạy song song được.

Swagger UI ở `/api/v1/docs`, bản JSON ở `/api/v1/docs-json`.

## Thêm một feature module

1. Tạo `src/routes/<feature>/` theo bộ `*.module.ts`, `*.controller.ts`, `*.service.ts`,
   `*.repo.ts`, `*.model.ts`, `*.dto.ts`, `*.error.ts`.
2. Thêm model vào `prisma/schema.prisma`, rồi `npm run prisma:migrate:create`.
3. Khai báo module trong mảng `imports` của `src/app.module.ts`.
4. Chạy `npm run seed:permissions` để sinh Permission row cho route mới — guard từ chối
   mọi route chưa có Permission tương ứng. Chạy **sau khi** route đã khai báo xong, và nhớ
   xoá cache role-permission, nếu không mọi route mới trả 403 cho tất cả kể cả admin.

> Tên module quyền lấy từ **đường dẫn route**, không phải tên thư mục: `@Controller('admin/users')`
> trong `src/routes/user/` seed vào module `ADMIN`.

Service dùng chung cho nhiều feature thì đặt trong `src/shared/` và đăng ký ở
`sharedServices` trong `src/shared/shared.module.ts`.

## Queue consumer

Kafka handler không chạy trong tiến trình API. `src/consumer/main.ts` khởi động một Nest
application context không có HTTP controller; cổng `QUEUE_CONSUMER_PORT` chỉ phục vụ
`GET /health`. Nhờ vậy một feature module có thể export service dùng chung cho cả controller
lẫn queue handler mà không mở API route trên cổng consumer.

Handler mới implement `QueueConsumerHandler`, inject service nghiệp vụ như bình thường, rồi
thêm vào mảng `handlerTypes` trong `src/consumer/consumer.module.ts`. Topic tương ứng khai
trong `KAFKA_TOPICS` của `.env` (chưa có prefix) để job `kafka-init` tạo sẵn. Chi tiết:
[src/consumer/README.md](src/consumer/README.md).

## Job định kỳ (cron service)

Job định kỳ chạy trong tiến trình riêng (`src/cron/main.ts`, prod là container
`a2matex-cron`), dùng chung code, Prisma, Redis và object storage với API, chỉ mở
`GET /api/v1/health` trên `CRON_PORT`.

| Biến                          | Mặc định | Ý nghĩa                                         |
| ----------------------------- | -------- | ----------------------------------------------- |
| `CRON_PORT`                   | `3001` (`.env.example`: `9998`) | cổng health của cron service    |
| `CRON_SHUTDOWN_GRACE_SECONDS` | `30`     | thời gian chờ job đang chạy dở khi nhận SIGTERM |

Job mới implement `CronJobDefinition` (tên, `envKey`, lịch, `run()` phải idempotent), rồi
thêm vào cả `providers` lẫn `inject` của provider `CRON_JOBS` trong `src/cron/cron.module.ts`.
Lịch chỉ đọc từ biến môi trường lúc khởi động; biểu thức sai làm cron service thoát ngay
với thông báo nêu đúng tên biến, API không bị ảnh hưởng.

## Triển khai

`.github/workflows/deploy.yml` build image, đẩy lên GHCR rồi cập nhật VPS. **Trigger tự động
theo nhánh `staging` đã được gỡ**, chỉ còn chạy tay (`workflow_dispatch`): workflow vẫn mang
`APP_DIR=/opt/a2matex` và các secret `VPS_*` của `a2matex-be`. Vì repo mới nằm cùng GitHub org,
secret cấp org sẽ được kế thừa, nên một push vào `staging` sẽ `rsync --delete` đè lên backend
đang chạy thật.

Trước khi mở lại trigger tự động, cần trỏ repo này về hạ tầng riêng:

- `env.APP_DIR` trong `.github/workflows/deploy.yml`
- secrets `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_PORT` ở cấp repo
- `IMAGE_REPO` trong `.env.production` trên VPS
