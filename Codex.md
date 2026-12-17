Loop การทำงาน
1. ไปอ่าน Miro board Cozy Web และ Frame TODO List User Story Mapping และทำความเข้าใจ scope ของงานที่ต้อง implement
2. Grill user ด้วย skills grilling
3. ผลที่ได้ save ลง Product Backlog Item ตามที่ user ระบุ เช่น PBI#001.md เก็บไว้ใน folder 01.Product Backlogs
4. Details ใน Product Backlog Item
    4.1 List ของ Feature ที่มาจาก Miro board Cozy Web, Frame TODO List User Story Mapping
    4.2 Summary หลังจากการ Grill user
    4.3 Acceptance Criteria ของแต่ละ Feature
    4.4 BDD Specification ของแต่ละ Feature (Given, When, Then) เพื่อเตรียมไว้เขียน unit test
    4.5 ใส่ check list หน้าหัวข้อของ BDD Specification (-[ ]) เพื่อใช้ track งานว่าทำ BDD ข้อไหนไปแล้วบ้าง
5. เริ่ม implement ตาม scope ที่กำหนดไว้ใน Product Backlog Item
    5.1 implement code ตาม design documents ใน folder 02.Design
    5.2 เขียน unit tests ตาม BDD ก่อน แล้ว implement code ตาม scope ของ BDD
    5.3 make sure unit tests ทั้งหมดผ่าน และ code coverage ส่วน business logic 100%
    5.4 source code เก็บไว้ที่ folder 03.Code และ push ขึ้น GitHub
    5.5 mark - [x] ใน check list ของ BDD Specification ที่ทำเสร็จแล้ว
6. Test
    6.1 implement UI Tests ด้วย Playwright เพื่อ makesure ว่า UI ทำงานได้ตาม BDD เก็บไว้ใน folder 04.Tests
    6.2 run test จริง
    6.3 update PBI โดยเอาชื่อำไฟล์ของ unit tests และ code มาใส่ท้าย PBI ด้วย เพื่อ make sure ว่า implement ครบและตรงตาม BDD Spec
7. . Deploy
    7.1 Build/run ด้วย Docker compose บน local Deploy