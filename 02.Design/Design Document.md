# TODOLIST Design Document

TODOLIST เป็นเว็บแอปที่ใช้สถาปัตยกรรม Monolith

| ส่วนประกอบ | เทคโนโลยี |
| --- | --- |
| UI | React.js + Bootstrap 5.2.3 |
| API | NestJS |
| ฐานข้อมูล | PostgreSQL |
| Database migration | Flyway |

## โครงสร้าง source code

- `03.Code/frontend` — React, Vite, Bootstrap และไอคอน UI
- `03.Code/backend` — NestJS API และการเข้าถึง PostgreSQL
- `03.Code/backend/migrations` — SQL migrations แบบมีเวอร์ชันของ Flyway

ใช้ npm workspaces ใน `03.Code` เพื่อ build และติดตั้ง dependencies ของ frontend กับ backend ร่วมกัน NestJS เสิร์ฟไฟล์ React ที่ build แล้วจาก `frontend/dist` บน origin เดียวกับ API

## Database migration และ local deployment

Docker Compose ใน `05.Deployment/compose.yaml` จะเปิด PostgreSQL รัน Flyway จนสำเร็จ แล้วจึงเปิด NestJS โดย Flyway จะบันทึก migration ที่ทำแล้วใน `flyway_schema_history`

เมื่อพบฐานข้อมูลเดิมจากรุ่นก่อนที่ยังไม่มี Flyway จะสร้าง baseline เวอร์ชัน 0 แล้วใช้ SQL migrations ที่รองรับ schema เดิมเพื่อเพิ่มส่วนที่ขาด โดยเก็บข้อมูลของงานไว้

```sh
# build และเปิดเว็บจากโฟลเดอร์ TODOLIST
docker compose -f 05.Deployment/compose.yaml up --build -d --wait

# ตรวจสถานะ migrations
docker compose -f 05.Deployment/compose.yaml run --rm flyway info

# รัน integration tests บนฐานข้อมูลแยก
npm --prefix 04.Tests run test:migration
```
