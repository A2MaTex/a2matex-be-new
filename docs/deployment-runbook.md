# Runbook triển khai

**Hệ thống**: `a2matex-be-new` · **Spec**: [specs/002-gcp-vm-deploy](../specs/002-gcp-vm-deploy/spec.md)

Tài liệu này là **nguồn quy trình duy nhất** của repo. Nếu một lệnh ở đây khác với thực tế,
thực tế đúng và tài liệu sai — sửa tài liệu trong cùng thay đổi đó (FR-035).

> **Trạng thái**: hạ tầng **chưa dựng**. Mục 1 → 3 là việc chưa làm. Mục 4 → 6 mô tả hệ thống
> sau khi dựng xong. Phép thử ở mục 7 **chưa chạy lần nào**.

---

## 0. Ba điều dễ sai nhất

Đặt lên đầu vì cả ba đều **không báo đỏ** khi sai.

| Điều | Hậu quả | Chống bằng |
| --- | --- | --- |
| Chạy lại bước khởi tạo vai trò | Mật khẩu quản trị bị đặt lại; một tài khoản **đã bị thu hồi quyền được khôi phục âm thầm** | Mục 5.2 — chỉ chạy **một lần**, mãi mãi |
| Quên `TRUST_PROXY=1` | Chống dò gom mọi người về địa chỉ của lớp proxy và **chặn nhầm tất cả** | Mục 7.4 |
| Địa chỉ chuyển hướng không khớp phía Google/GitHub | Hệ thống lên xanh, **đăng nhập mạng xã hội thất bại** dù thông tin đăng nhập đúng | Mục 3.3 |

---

## 1. Dựng hạ tầng

**Không cần cài `gcloud`.** Mọi tài nguyên tạo trên Console ở trình duyệt. Phần có lệnh là
những lệnh chạy **trên VM qua SSH** (mục 1.7, 1.9) — đó là máy Linux, không liên quan tới máy
bạn.

> Nhãn menu trên Console có thể đổi theo thời gian. **Giá trị trong các bảng dưới mới là thứ
> quan trọng** — chúng không đổi. Tìm theo tên trường, đừng tìm theo vị trí nút.

### 1.0 Bảng tên tài nguyên — điền một lần, dùng xuyên suốt

Mọi tên **phải khác** `a2matex-be`. Hệ thống đó đang chạy thật tại `api.a2matex.com` →
`34.87.159.150`, project `a2matex-prod`, máy `a2matex-vps`, IP `a2matex-ip`, Cloud SQL
`a2matex-pg`. Trùng tên là cách nhanh nhất để thao tác nhầm máy.

| Thứ | Giá trị dùng | Của `a2matex-be` (KHÔNG được trùng) |
| --- | --- | --- |
| Project ID | `a2matex-be-new-production` *(đã tạo)* | `a2matex-prod` |
| Vùng / Zone | `asia-southeast1` / `asia-southeast1-b` | (giống — không sao) |
| Tên máy ảo | `a2matex-new-vps` | `a2matex-vps` |
| Tên IP tĩnh | `a2matex-new-ip` | `a2matex-ip` |
| Network tag | `a2matex-new-web` | `a2matex-web` |
| Cloud SQL instance | `a2matex-new-pg` | `a2matex-pg` |
| Thư mục cài đặt | `/opt/a2matex-be-new` | `/opt/a2matex` |
| Tên miền | *bạn chọn* — ví dụ `api-qa.a2matex.com` | `api.a2matex.com` |
| Khoá SSH | `~/.ssh/a2matex-new-deploy` | `~/.ssh/a2matex-deploy` |

Chuẩn bị sẵn **hai mật khẩu**, sinh trên máy bạn:

```bash
openssl rand -base64 24    # mật khẩu root Cloud SQL
openssl rand -base64 24    # mật khẩu role app `a2matex`
```

Lưu vào trình quản lý mật khẩu ngay. Mật khẩu thứ hai dùng lại ở mục 1.8.3 và mục 3.

### 1.1 Project và API

**Console → thanh chọn project (góc trên trái) → New Project**

| Trường | Giá trị |
| --- | --- |
| Project name | `a2matex-be-new production` |
| Project ID | `a2matex-be-new-production` |

Rồi **Billing → Link a billing account**. Không có bước này thì mọi thứ sau đều báo lỗi quota.

**APIs & Services → Enable APIs and services**, bật 4 cái:

- Compute Engine API
- Cloud SQL Admin API
- Service Networking API
- Cloud Logging API

**Phép kiểm**: thanh chọn project hiển thị `a2matex-be-new-production`. Kiểm lại trước mỗi mục sau —
tạo nhầm tài nguyên vào `a2matex-prod` là lỗi khó gỡ.

### 1.2 Địa chỉ IP tĩnh — TRƯỚC khi tạo máy

**VPC network → IP addresses → Reserve external static IP address**

| Trường | Giá trị |
| --- | --- |
| Name | `a2matex-new-ip` |
| Network Service Tier | Premium |
| IP version | IPv4 |
| Type | **Regional** |
| Region | `asia-southeast1` |
| Attached to | *để trống* — gắn ở 1.4 |

Ghi lại IP hiện ra. Nó là giá trị cho DNS (1.6) và secret `VPS_HOST` (2.2).

**Hạ tầng đã dựng ngày 2026-12-03:**

| Tài nguyên | Giá trị |
| --- | --- |
| Project ID | `a2matex-be-new-production` |
| IP tĩnh | `136.85.31.130` |
| Máy ảo | `a2matex-new-vps`, e2-small, `asia-southeast1-b` |
| Tên miền | `api-qa.a2matex.com` |
| Cloud SQL | `a2matex-new-pg` |
| — Private IP | `10.18.160.3` ← `POSTGRES_HOST` |
| — Public IP | `35.240.220.62` (chỉ cho Auth Proxy) |

> Phải tạo **trước** máy. Gắn sau khiến máy mang IP tạm trong khoảng thời gian đó, và **IP tạm
> đổi khi máy khởi động lại** — tên miền sẽ trỏ vào hư không.

### 1.3 Luật tường lửa

**VPC network → Firewall → Create firewall rule**

| Trường | Giá trị |
| --- | --- |
| Name | `a2matex-new-web-allow` |
| Network | `default` |
| Direction | Ingress |
| Action on match | Allow |
| Targets | **Specified target tags** |
| Target tags | `a2matex-new-web` |
| Source filter | IPv4 ranges |
| Source IPv4 ranges | `0.0.0.0/0` |
| Protocols and ports | Specified → **TCP: `80,443`** và **UDP: `443`** |

UDP 443 là HTTP/3. Thiếu nó hệ thống vẫn chạy, chỉ là không có HTTP/3.

Cổng 22 do luật mặc định của mạng `default` cấp sẵn, không phải tạo.

> **Đừng tick "Allow HTTP/HTTPS traffic" ở form tạo máy.** Nó tạo luật dùng chung tên
> `default-allow-http` với tag `http-server`, và không mở UDP 443.
>
> Tường lửa mức mạng là lớp bắt buộc. `ufw` trong máy **không thay thế được** — mở cổng trong
> máy mà quên mức mạng thì triệu chứng là "hết thời gian chờ" chứ không phải "bị từ chối", rất
> dễ đi tìm nhầm chỗ. Ngược lại `ufw` **không chặn được** cổng do Docker publish, nên tường lửa
> VPC mới là chốt chặn thật.

### 1.4 Máy ảo

**Compute Engine → VM instances → Create instance**

| Mục | Trường | Giá trị |
| --- | --- | --- |
| Machine configuration | Name | `a2matex-new-vps` |
| | Region / Zone | `asia-southeast1` / `asia-southeast1-b` |
| | Series / Machine type | **E2** / **e2-small** (2 vCPU chia sẻ, 2 GB) |
| OS and storage | Image | **Ubuntu 24.04 LTS** (x86/64) |
| | Boot disk type / size | Balanced persistent disk / **20 GB** |
| Networking | Network tags | `a2matex-new-web` |
| | Firewall tick boxes | **bỏ trống cả hai** — đã có luật ở 1.3 |
| | External IPv4 address | chọn **`a2matex-new-ip`** |
| Advanced → Metadata | key / value | `enable-oslogin` / `FALSE` |

> **e2-small là dư cho ngăn xếp này.** `a2matex-be` chạy e2-small với cả Kafka, Kafka UI, cron
> và consumer. Ở đây chỉ còn 3 tiến trình thường trực (API, Redis, Caddy), Postgres nằm ngoài
> máy, và không build gì trên máy. Vẫn thêm swap ở 1.7 làm đệm lúc kéo ảnh.
>
> `enable-oslogin=FALSE` để khoá SSH đưa qua metadata ở 1.5 có hiệu lực. Bỏ qua nó thì
> project có thể đang bật OS Login và metadata bị phớt lờ — triệu chứng là `Permission denied`
> dù khoá đúng.

Chi phí tham khảo tại Singapore: e2-small ~15 USD/tháng + ~2 USD đĩa; Cloud SQL `db-g1-small`
~30 USD/tháng.

### 1.5 Khoá SSH — tạo trên máy bạn, dán vào Console

Khoá **mới**. `~/.ssh/a2matex-deploy` đang mở VPS production của `a2matex-be` — dùng lại nghĩa
là một khoá mở được cả hai máy, mất một khoá là mất cả hai hệ thống.

Trên máy bạn:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/a2matex-new-deploy -N "" -C "github-actions-a2matex-be-new"
echo "deploy:$(cat ~/.ssh/a2matex-new-deploy.pub)"
```

Copy **nguyên dòng** vừa in ra (bắt đầu bằng `deploy:ssh-ed25519 ...`).

**Compute Engine → VM instances → `a2matex-new-vps` → Edit → SSH Keys → Add item** → dán vào
→ Save.

Tiền tố `deploy:` là thứ quyết định tên user Linux. Guest agent của Google sẽ tự tạo user
`deploy` có quyền sudo. Đợi ~30 giây rồi kiểm từ máy bạn:

```bash
ssh -i ~/.ssh/a2matex-new-deploy deploy@<IP tĩnh> 'whoami && sudo -n true && echo "sudo OK"'
```

Phải in ra `deploy` và `sudo OK`.

> **Từ đây mọi lệnh trên máy chạy bằng user `deploy` qua khoá này.** Dùng nút **SSH** trên
> Console hay `gcloud compute ssh` sẽ tạo một user Linux khác theo tài khoản Google của bạn, và
> bước `chown` ở 1.7 sẽ gán nhầm cho user đó — CI về sau không ghi được vào `/opt/a2matex-be-new`.

### 1.6 Trỏ tên miền — PHẢI xong trước lần triển khai đầu

Tên miền `a2matex.com` quản DNS tại **zonedns.vn** (nameserver `ns1-4.zonedns.vn`), đăng nhập
bằng chính tên miền làm tên tài khoản. Thêm bản ghi:

```
Type: A     Host: api-qa     Value: <IP tĩnh ở 1.2>     TTL: mặc định
```

**Phép kiểm** — hỏi cả bốn nameserver, vì chúng có thể lệch nhau một lúc:

```bash
for ns in ns1 ns2 ns3 ns4; do
  echo -n "$ns: "; dig +short "@${ns}.zonedns.vn" api-qa.a2matex.com A
done
```

Cả bốn phải trả về cùng một IP. Let's Encrypt xác minh quyền sở hữu bằng cách truy cập tên
miền — chưa phân giải thì lần triển khai đầu **lên nhưng không phục vụ được HTTPS**.

> **Chưa muốn động vào DNS thật?** Dùng `sslip.io`: đặt tên miền là
> `<IP-với-dấu-gạch>.sslip.io`, ví dụ IP `34.1.2.3` → `34-1-2-3.sslip.io`. Nó tự phân giải, và
> Let's Encrypt cấp chứng chỉ **thật** cho tên đó. Sau này đổi sang tên miền riêng chỉ là sửa
> `APP_DOMAIN` trong `.env.production` rồi deploy lại.

### 1.7 Docker, swap, thư mục cài đặt

Những lệnh này chạy **trên VM**, không phải máy bạn:

```bash
ssh -i ~/.ssh/a2matex-new-deploy deploy@<IP tĩnh>
```

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker "$USER"
newgrp docker
docker compose version

sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw enable

sudo fallocate -l 1G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h

sudo mkdir -p /opt/a2matex-be-new/deploy
sudo chown -R "$USER" /opt/a2matex-be-new
```

**Không** mở 5432 hay 6379. Postgres nằm trên Cloud SQL qua IP nội bộ; Redis chỉ trong mạng
Docker, vào từ máy cá nhân bằng đường hầm SSH.

### 1.8 Cloud SQL — thể hiện RIÊNG

#### 1.8.1 Tạo instance

**SQL → Create instance → PostgreSQL**

| Mục | Trường | Giá trị |
| --- | --- | --- |
| | Edition | **Enterprise** (không phải Enterprise Plus) |
| | Instance ID | `a2matex-new-pg` |
| | Password (user `postgres`) | mật khẩu root ở 1.0 |
| | Database version | **PostgreSQL 17** |
| | Region / Zonal availability | `asia-southeast1` / **Single zone**, `asia-southeast1-b` |
| Machine | Machine type | Shared core → **1 vCPU, 1.7 GB** (`db-g1-small`) |
| Storage | Type / Size | **SSD** / 10 GB, bật *Enable automatic storage increases* |
| Connections | Private IP | ✅ **tick**, network `default` |
| | Public IP | ✅ tick, **KHÔNG** thêm Authorized network nào |
| Data Protection | | Automated backups ✅ · Point-in-time recovery ✅ · Deletion protection ✅ |
| | Backup window | 20:00 UTC (= 03:00 giờ Việt Nam) |
| Maintenance | | Sunday, 20:00 UTC |

> **Khi tick Private IP, Console sẽ báo thiếu "private service access" và hiện nút
> `SET UP CONNECTION` / `ENABLE API`.** Bấm nó, để Console tự cấp dải IP và tạo kết nối. Đây là
> cấu hình **theo từng project** — `a2matex-prod` đã có không giúp gì cho project này. Bỏ qua
> bước này thì Cloud SQL không có IP `10.x` trong VPC, và triệu chứng ở 1.8.4 là lệnh đầu
> **hết giờ**, không báo lỗi gì rõ ràng.

Tạo mất 5–10 phút. Xong, mở trang instance và ghi lại **Private IP address** (dạng `10.x.x.x`)
và **Public IP address**.

> Public IP chỉ để Cloud SQL Auth Proxy của dev nối tới. Không có authorized network nào nên
> kết nối thẳng từ Internet bị từ chối — xác nhận ở 1.8.4.

#### 1.8.2 Database

**SQL → `a2matex-new-pg` → Databases → Create database** → tên `a2matex`.

#### 1.8.3 Role của app

> **Không** tạo user ở tab **Users** của Console — user tạo ở đó được cấp `cloudsqlsuperuser`.

**SQL → `a2matex-new-pg` → Cloud SQL Studio** → database `postgres`, user `postgres`, mật khẩu
root → chạy:

```sql
CREATE ROLE a2matex LOGIN PASSWORD '<mật khẩu role app ở 1.0>';
GRANT a2matex TO postgres;
ALTER DATABASE a2matex OWNER TO a2matex;
```

Role app là chủ database nhưng không phải superuser. Migration của Prisma chạy bằng role này
nên mọi bảng sẽ thuộc về nó.

Rồi **đổi sang database `a2matex`** (vẫn user `postgres`), dán toàn bộ nội dung
`deploy/postgres/roles.sql` trong repo và chạy — tạo `db_readonly` và `db_readwrite` cho dev.
Chạy lại không lỗi.

#### 1.8.4 Kiểm từ trên VM — ba lệnh, ba kết quả KHÁC nhau

Chạy trên VM (cần Docker ở 1.7). Dùng image Postgres chỉ để mượn `psql`:

```bash
PG=postgres:17-alpine
PRIV=<Private IP>; PUB=<Public IP>; PW='<mật khẩu role app>'

docker run --rm -e PGPASSWORD="$PW" $PG psql "postgresql://a2matex@$PRIV:5432/a2matex?sslmode=require" -c 'select 1'
docker run --rm -e PGPASSWORD="$PW" $PG psql "postgresql://a2matex@$PRIV:5432/a2matex?sslmode=disable" -c 'select 1'
docker run --rm -e PGPASSWORD="$PW" $PG psql "postgresql://a2matex@$PUB:5432/a2matex?sslmode=require" -c 'select 1'
```

| Lệnh | Kỳ vọng | Sai thì |
| --- | --- | --- |
| Private + SSL | trả về `1` | hết giờ → thiếu private service access (1.8.1) |
| Private + no SSL | **bị từ chối** | chạy được → chưa bật *Allow only SSL* |
| Public + SSL | **hết giờ** | chạy được → có authorized network thừa, gỡ đi |

Ba kết quả phải **khác nhau**. Giống nhau nghĩa là có gì đó chưa đúng.

### 1.9 Ops Agent — thu log lên Cloud Logging

App ghi mỗi request thành một dòng JSON ra stdout, kèm `traceId` trả về client qua header
`X-Trace-Id`. Agent đọc file log của container rồi đẩy lên Cloud Logging, nhờ vậy dán trace ID
vào Logs Explorer là ra đúng bản ghi, không cần dựng lại lỗi ở máy local.

Không phải cấp IAM: service account mặc định của máy đã có scope `logging.write`. Cài trên VM:

```bash
curl -sSO https://dl.google.com/cloudagents/add-google-cloud-ops-agent-repo.sh
sudo bash add-google-cloud-ops-agent-repo.sh --also-install
rm add-google-cloud-ops-agent-repo.sh
systemctl is-active google-cloud-ops-agent
```

> **Không chép cấu hình bằng tay.** Receiver phải trỏ đường dẫn tuyệt đối tới file log của
> container, mà Compose cấp container ID mới mỗi lần tạo lại — cấu hình chép tay sẽ chết ngay
> sau lần deploy kế tiếp và **không báo lỗi gì**: agent vẫn `active`, chỉ là không còn bản ghi
> mới. `deploy/vps-deploy.sh` tự sinh lại cấu hình sau mỗi lần deploy và chỉ restart agent khi
> đường dẫn đổi.

Cài xong là đủ cho lúc này. Sau lần deploy đầu (mục 4), nếu muốn có log ngay mà không chờ lần
deploy thứ hai:

```bash
LOG_PATH=$(docker inspect --format '{{.LogPath}}' a2matex-new-app)
sed "s|^\( *- \).*CONTAINER_ID.*|\1$LOG_PATH|" \
  /opt/a2matex-be-new/deploy/google-cloud-ops-agent.yaml \
  | sudo tee /etc/google-cloud-ops-agent/config.yaml >/dev/null
sudo systemctl restart google-cloud-ops-agent
```

Tên container là `a2matex-new-app`, **không phải** `a2matex-app` — đó là máy khác.

---

## 2. Nối quy trình tự động vào máy

### 2.1 Tệp dấu máy đích — thứ duy nhất ngăn triển khai nhầm

```bash
printf 'a2matex-be-new' > /opt/a2matex-be-new/.deploy-target
cat /opt/a2matex-be-new/.deploy-target && echo
```

> **Vì sao nó hiệu quả**: máy của `a2matex-be` không có tệp này và sẽ không bao giờ có. Mặc
> định là **thất bại an toàn** — một máy chưa được chuẩn bị cho repo này không nhận được thao
> tác ghi nào.
>
> **Đây không phải bí mật.** Nó không chống kẻ tấn công, nó chống **nhầm lẫn**. Đó là lý do
> nội dung là tên repo chứ không phải chuỗi ngẫu nhiên: người đọc tệp trên máy phải biết ngay
> máy đó thuộc hệ thống nào.
>
> Xuống dòng cuối tệp không sao — bước kiểm so sánh bỏ qua khoảng trắng. Khoảng trắng **giữa**
> chuỗi thì có.

### 2.2 Bí mật — khai ở phạm vi REPOSITORY

GitHub → repo `a2matex-be-new` → Settings → Secrets and variables → Actions →
**Repository secrets**.

| Tên | Giá trị |
| --- | --- |
| `VPS_HOST` | IP tĩnh ở 1.2 |
| `VPS_USER` | `deploy` |
| `VPS_SSH_KEY` | **toàn bộ** nội dung `~/.ssh/a2matex-new-deploy` (khoá riêng, gồm cả dòng BEGIN/END) |
| `VPS_TARGET_ID` | `a2matex-be-new` |
| `VPS_PORT` | bỏ trống (mặc định 22) |

Lấy nội dung `VPS_SSH_KEY` trên máy bạn — **khoá riêng**, không phải `.pub`:

```bash
cat ~/.ssh/a2matex-new-deploy | pbcopy
```

Dán cả khối, gồm cả hai dòng `-----BEGIN OPENSSH PRIVATE KEY-----` và
`-----END OPENSSH PRIVATE KEY-----`. Thiếu một dòng là CI không đăng nhập được.

> **Đây là chỗ nguy hiểm nhất của cả mục 2.** Nếu tổ chức có secret cùng tên ở cấp organization
> — và `a2matex-be` rất có thể đã khai `VPS_HOST` ở đó — thì repo này **thừa hưởng** chúng.
> Giá trị của repo thắng, nhưng đó là hành vi **ngầm**: xoá secret của repo thì giá trị cũ âm
> thầm có hiệu lực trở lại và lần triển khai sau đi sang máy của `a2matex-be`.
>
> Tệp dấu ở 2.1 là lớp không phụ thuộc vào việc ai khai secret ở đâu. **Cả hai đều cần.**

**Phép kiểm**: trang Secrets hiển thị đủ 4 mục dưới tiêu đề **Repository secrets**. Nếu chúng
nằm dưới tiêu đề *Organization secrets* thì chưa đạt — đó là giá trị kế thừa, không phải của
repo này.

---

## 3. Tệp cấu hình trên máy

`/opt/a2matex-be-new/.env.production` — **chỉ tồn tại trên máy, không bao giờ vào mã nguồn.**

```bash
scp .env.production.example <máy>:/opt/a2matex-be-new/.env.production
```

Rồi điền hết. **Phép kiểm**: `grep CHANGE_ME /opt/a2matex-be-new/.env.production` → rỗng.

> `deploy/vps-deploy.sh` cũng kiểm điều này, nhưng kiểm **sau** khi đã đồng bộ tệp. Kiểm
> trước ở đây tiết kiệm một vòng triển khai.

### 3.1 Nhóm làm app TỪ CHỐI KHỞI ĐỘNG nếu sai

| Giá trị | Sai thế nào |
| --- | --- |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Khai **nửa cặp** → app không khởi động |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | Như trên |
| `OAUTH_REDIRECT_URI_ALLOWLIST` | Rỗng trong khi đã khai thông tin đăng nhập → app không khởi động |

Triệu chứng: triển khai dừng ở bước 9 (chờ sức khoẻ), container app khởi động lại liên tục.

### 3.2 Nhóm làm app LÊN XANH RỒI MỚI HỎNG

Nguy hiểm hơn nhóm trên, vì không có gì báo đỏ.

| Giá trị | Sai thế nào |
| --- | --- |
| `TRUST_PROXY` | Không bật → chống dò gom **mọi người** về địa chỉ của Caddy và chặn nhầm tất cả |
| `OAUTH_REDIRECT_URI_ALLOWLIST` | Không trùng cấu hình phía Google/GitHub → đăng nhập mạng xã hội thất bại dù thông tin đăng nhập đúng |
| `DATABASE_URL` thiếu `sslmode=require` | Bước đổi cấu trúc dữ liệu thất bại ở bước 6 |

### 3.3 Địa chỉ chuyển hướng — đã gặp thật

Giá trị trong `OAUTH_REDIRECT_URI_ALLOWLIST` phải **trùng từng ký tự** với giá trị khai trong
Google Cloud Console và GitHub OAuth App. Lệch một dấu `/` cuối cũng trả `redirect_uri_mismatch`.

Lỗi này đã xảy ra trong môi trường phát triển của feature 001.

---

## 4. Trình tự một lần triển khai

Kích hoạt: GitHub → Actions → Deploy → Run workflow. **Chưa có trigger tự động** (FR-005).

```
1. Kiểm tra máy đích           ← CHỈ ĐỌC. Sai → dừng, chưa ghi gì
2. Cổng chất lượng             ← Đỏ → dừng, chưa đẩy ảnh
3. Dựng và đẩy ảnh lên GHCR
4. Đồng bộ deploy/ (rsync)     ← Thao tác ghi ĐẦU TIÊN
5. Kiểm CHANGE_ME              ← Còn sót → dừng
6. Đổi cấu trúc dữ liệu        ← Thất bại → dừng, KHÔNG khởi động phiên bản mới
7. Khởi động ngăn xếp
8. Sinh quyền                  ← Tự động. Bỏ qua CÓ THÔNG BÁO khi chưa khởi tạo
9. Chờ sức khoẻ, hạn 120s
10. Làm mới đường dẫn thu log, dọn ảnh cũ
```

**Bước 1 phải đứng trước bước 4.** Thao tác ghi xảy ra ở bước 4, nên một phép kiểm đặt sau đó
là đặt sau thiệt hại. Đó là lý do nó là một step riêng trong workflow, không nằm trong
`vps-deploy.sh` — script đó chỉ chạy **sau** khi tệp đã bị ghi đè.

**Bước khởi tạo vai trò KHÔNG nằm trong trình tự này** và không được đưa vào — xem mục 5.2.

---

## 5. Khởi tạo dữ liệu — chỉ lần đầu

| Bước | Lần đầu | Các lần sau |
| --- | --- | --- |
| Khởi tạo vai trò | **chạy tay**, một lần | **không chạy lại** — xem 5.2 |
| Sinh quyền | **chạy tay** một lần, sau khi vai trò đã có | tự động ở bước 8 |

### 5.1 Vì sao sinh quyền không tự lo được ở lần đầu

Nó cần một vai trò quản trị **và** một tài khoản mang vai trò đó. Lần triển khai đầu chạy
trên cơ sở dữ liệu vừa tạo cấu trúc xong — chưa có gì. Nên bước 8 **tự bỏ qua và in ra lý do**:

```
Skipped: no admin role with an assigned user, so there is nobody to attribute
permission rows to. This is expected on a first deploy. ...
```

Thấy dòng này ở lần đầu là **đúng**. Không thấy dòng nào cho bước 8 là **sai** — nghĩa là
bước 8 không chạy, và đó là lỗi triển khai chứ không phải lỗi phân quyền.

```bash
cd /opt/a2matex-be-new
compose() { docker compose --env-file .env.production --env-file .env.deploy \
              -f deploy/docker-compose.prod.yaml "$@"; }

compose --profile seed run --rm seed-roles        # 5.2 — MỘT LẦN DUY NHẤT
compose --profile seed run --rm seed-permissions  # từ đây về sau tự động
```

**Phép kiểm**: đúng **một** tổ chức đang hoạt động (nhiều hơn một làm **mọi cửa đăng nhập trả
lỗi dịch vụ**), hai vai trò hệ thống, quản trị viên đầu tiên đăng nhập được qua tên miền.

### 5.2 ⚠️ KHÔNG chạy lại bước khởi tạo vai trò

Khi tài khoản quản trị đã tồn tại, `seed-roles` **không bỏ qua mà ghi đè**:

1. Đặt lại mật khẩu từ `ADMIN_PASSWORD` trong `.env.production` — mật khẩu quản trị viên tự
   đổi bị trả về giá trị trong tệp.
2. Ép `status` về `ACTIVE` — một quản trị viên **đã bị thu hồi quyền** được **khôi phục âm
   thầm**. Không log nào nói rằng một người bị thu hồi vừa quay lại.

Cần đặt lại mật khẩu quản trị? Dùng chức năng đặt lại mật khẩu trong ứng dụng, **không** dùng
bước seed.

---

## 6. Khi hỏng — triệu chứng và nguyên nhân

Mỗi bước hỏng cho một triệu chứng khác nhau. Đọc từ trên xuống.

| Triệu chứng | Nguyên nhân gần như chắc chắn |
| --- | --- |
| Dừng ở `Verify deploy target`, chưa chạm máy | Tệp dấu sai/thiếu (2.1), hoặc `VPS_TARGET_ID` chưa khai (2.2), hoặc máy không kết nối được |
| Dừng trước khi dựng ảnh | Cổng chất lượng đỏ |
| Dừng ngay sau khi đồng bộ | `.env.production` còn `CHANGE_ME` (mục 3) |
| Dừng ở bước đổi cấu trúc dữ liệu | `DATABASE_URL` sai, hoặc thiếu `sslmode=require` |
| Container app khởi động lại liên tục | Khai nửa cặp OAuth, hoặc allowlist rỗng (3.1) |
| Chờ một container không tồn tại | Vòng lặp chờ sức khoẻ còn tên dịch vụ đã gỡ — `deploy/vps-deploy.sh`, danh sách `for container in` |
| **Xanh hết, nhưng mọi route từ chối mọi người** | Bước 8 không chạy. Xem mục 5.1 |
| **Xanh hết, nhưng cả văn phòng bị chặn đăng nhập** | `TRUST_PROXY` chưa bật (3.2) |
| **Xanh hết, nhưng đăng nhập Google/GitHub thất bại** | Địa chỉ chuyển hướng không khớp (3.3) |

Bốn dòng cuối là loại nguy hiểm nhất: hệ thống **lên xanh** rồi mới hỏng ở tầng hành vi.

### 6.1 Xem log

```bash
docker logs --tail 100 a2matex-new-app
docker logs --tail 100 a2matex-new-migrate
cd /opt/a2matex-be-new && compose ps
```

Sau khi Ops Agent chạy, log xem được ở Cloud Logging mà **không cần SSH vào máy**.

---

## 7. Quay lui

```
GitHub → Actions → Deploy → Run workflow → image_tag = sha-1a2b3c4
```

Bỏ qua bước dựng ảnh, chỉ ghim lại tag cũ và khởi động lại. Xong dưới 5 phút.

**Tag nào còn dùng được**: `deploy/vps-deploy.sh` giữ tag vừa triển khai cộng `KEEP_IMAGES`
(mặc định 2) bản mới nhất. Cũ hơn thế đã bị dọn khỏi máy — nhưng vẫn còn trên GHCR và sẽ được
tải lại.

### 7.1 ⚠️ Quay lui mã nguồn KHÔNG quay lui thay đổi cấu trúc dữ liệu

Nếu bản bị quay lui có kèm thay đổi cấu trúc dữ liệu, mã cũ sẽ chạy trên **cấu trúc mới**.
Prisma migrate chỉ đi tiến, không đi lùi.

Trước khi quay lui, trả lời: bản này có migration mới không?

- **Không** → quay lui an toàn.
- **Có** → kiểm tra migration đó có **tương thích ngược** không (thêm cột nullable: có; xoá
  cột, đổi tên, thêm ràng buộc NOT NULL: không). Không tương thích ngược thì phải viết
  migration đảo chiều rồi triển khai tiến, **không** quay lui.

---

## 8. Kiểm chứng sau khi dựng xong

Làm một lần, theo thứ tự. Chi tiết ở [`quickstart.md`](../specs/002-gcp-vm-deploy/quickstart.md) mục E.

| # | Phép kiểm | Đạt khi | Đã chạy |
| --- | --- | --- | --- |
| 8.1 | HTTPS + chứng chỉ | Chứng chỉ hợp lệ; HTTP được chuyển hướng | ✅ 2026-12-04 — 200, HTTP 308 → HTTPS |
| 8.2 | **Từ chối máy sai** | Trỏ `VPS_HOST` về máy khác → dừng ở bước 1, **không phiên SSH mới nào** trên máy đó | ❌ **BỎ QUA** 2026-12-04 |
| 8.3 | Bề mặt mạng | Quét cổng từ ngoài chỉ thấy 80, 443, 22. **5432 đóng** | ☐ |
| 8.4 | **Địa chỉ thật qua proxy** | Sai mật khẩu nhiều lần từ 2 địa chỉ → địa chỉ thứ hai **không bị phạt** | ☐ |
| 8.5 | Quay lui | Dưới 5 phút, **không dựng lại ảnh** | ☐ |
| 8.6 | Log tập trung | Tìm thấy lỗi ở Cloud Logging trong 2 phút, **không SSH** | ☐ |

### Lần triển khai đầu — 2026-12-04

Ảnh `sha-58534b2`, chạy tay từ nhánh `deploy`.

| Kiểm | Kết quả |
| --- | --- |
| `Verify deploy target` | ✅ qua trên máy thật |
| Đổi cấu trúc dữ liệu | ✅ sau khi sửa mật khẩu role (xem dưới) |
| Bước sinh quyền ở lần đầu | ✅ in ra `Skipped: no admin role with an assigned user...` rồi thoát 0, đúng FR-038 |
| Dịch vụ chạy | 3 — `a2matex-new-caddy`, `a2matex-new-app` (healthy), `a2matex-new-redis` (healthy) |
| HTTPS + chứng chỉ | ✅ 200, chứng chỉ hợp lệ; HTTP 308 → HTTPS |
| Khởi tạo dữ liệu | `Org=1 · Role=2 · User=1 · Permission=14` |
| Đăng nhập quản trị | ✅ 200, trả token |
| Route có gác quyền | ✅ `GET /api/v1/admin/users` → 200 có token, 401 không token |

**Hai sự cố trong lần đầu, cả hai đều đáng ghi lại:**

**1. Mật khẩu role không khớp `DATABASE_URL`** → Prisma `P1000`. Deploy dừng **an toàn**: log ghi
"Migration failed. The previous app version is still running; nothing was replaced", và script
khôi phục lại ghim ảnh cũ — đúng FR-018. Sửa bằng `ALTER ROLE a2matex PASSWORD ...` lấy giá trị
đọc thẳng từ `.env.production` trên máy, thay vì sửa file rồi chép lại.

> Khi tạo role ở mục 1.8.3, **đừng gõ lại mật khẩu bằng tay**. Đọc nó từ chính
> `.env.production` để không có cơ hội lệch.

**2. ⚠️ Cơ chế chặn deploy nhầm nằm theo TỪNG NHÁNH.**

Một lần chạy nhầm từ nhánh `main` — lúc đó `main` còn là commit gốc — đã dùng **bản workflow cũ**:
không có bước `Verify deploy target`, và `APP_DIR=/opt/a2matex`.

Workflow chạy từ nhánh nào thì dùng bản workflow **của nhánh đó**. Ô chọn nhánh trong giao diện
không hề cảnh báo điều này. Lần đó không hỏng gì, nhưng **nhờ may**: `rsync` không tạo được
`/opt/a2matex` vì `/opt` thuộc `root` và user `deploy` không có quyền ghi ở đó. Nếu thư mục ấy
tình cờ tồn tại, workflow cũ đã ghi đè vào đó.

Hệ quả: **hợp nhất bản vá vào nhánh mặc định sớm**, đừng để nhánh nào còn mang workflow chưa có
bước kiểm. Spec 002 không lường trước điều này — nó chỉ lộ ra khi chạy thật.

> ### ❌ 8.2 chưa từng chạy — quyết định của chủ repo, 2026-12-04
>
> Cơ chế chặn deploy nhầm đã được thấy **cho qua đúng máy** (lần triển khai đầu). Nó **chưa
> bao giờ được thấy chặn một máy sai**. Hai điều đó không thay thế nhau: một phép kiểm luôn
> trả "cho qua" cũng sẽ cho qua lần triển khai đầu y như vậy.
>
> Điều này quan trọng hơn bình thường vì trigger `push` đã bật. Từ giờ việc triển khai xảy ra
> **không có ai ngồi xem**, trong khi lớp bảo vệ duy nhất chống đích sai mới chỉ được chứng
> minh một nửa.
>
> Chạy bù lúc nào cũng được, mất 2 phút: đổi secret `VPS_HOST` sang `192.0.2.1` (dải dành
> riêng cho tài liệu, chắc chắn không có máy nào), chạy workflow tay, xem nó có dừng ở
> `Verify deploy target` không, rồi trả secret về. **Không** trỏ về máy của `a2matex-be` để
> thử — phép thử này tồn tại chính vì ta chưa chắc bước kiểm đúng.

> **8.2 là phép kiểm quan trọng nhất của cả hệ thống** — và là phép kiểm duy nhất chứng minh
> cơ chế bảo vệ thật sự hoạt động chứ không chỉ tồn tại trong cấu hình.
>
> **Đích của phép thử phải là một máy dùng-một-lần hoặc một địa chỉ không tồn tại — TUYỆT ĐỐI
> không phải máy của `a2matex-be`.** Phép thử này tồn tại chính vì ta chưa biết chắc bước 1
> đúng. Nếu bước 1 có lỗi, phép thử **trở thành** sự cố mà nó định ngăn.
>
> **8.4 không có cách phát hiện nào khác.** Sai nó thì hệ thống vẫn lên xanh, và triệu chứng
> chỉ lộ ra khi người thật bị chặn.

---

## 9. Bật triển khai tự động

**Chỉ sau khi 8.1 → 8.6 đều đạt, đặc biệt là 8.2.**

Thêm trigger `push` vào `.github/workflows/deploy.yml` và ghi kết quả 8.2 vào mục 8 của tài
liệu này kèm ngày chạy.

Bật tự động trước khi chứng minh được máy đích đúng là lặp lại chính xác tình huống đã khiến
trigger bị gỡ — chỉ khác là lần này không ai kịp can thiệp.
