// Danh mục chương và bài.
// Mỗi bài là một file trong thư mục data/. Muốn thêm bài mới:
//   1) upload file bài (ví dụ data/chuong-1/bai-1.js) lên GitHub
//   2) thêm một dòng { ten: "...", file: "..." } vào đúng chương bên dưới
// Một bài có nhiều bài kiểm tra thì dùng nhóm: { nhom: "Tên bài", bai: [ {ten, file}, ... ] }
const QUIZ_CATALOG = [
  {
    chuong: "Chương 1. Vật lý nhiệt",
    bai: []
  },
  {
    chuong: "Chương 2. Khí lý tưởng",
    bai: []
  },
  {
    chuong: "Chương 3. Từ trường",
    bai: [
      { ten: "Bài 6. Điện từ trường. Mô hình sóng điện từ", file: "data/chuong-3/bai-6.js" }
    ]
  },
  {
    chuong: "Chương 4. Vật lý hạt nhân",
    bai: [
      {
        nhom: "Cấu trúc hạt nhân",
        bai: [
          { ten: "Bài kiểm tra số 1", file: "data/chuong-4/cau-truc-hat-nhan/kiem-tra-1.js" },
          { ten: "Bài kiểm tra số 2", file: "data/chuong-4/cau-truc-hat-nhan/kiem-tra-2.js" },
          { ten: "Bài kiểm tra số 3", file: "data/chuong-4/cau-truc-hat-nhan/kiem-tra-3.js" },
          { ten: "Bài kiểm tra số 4", file: "data/chuong-4/cau-truc-hat-nhan/kiem-tra-4.js" }
        ]
      }
    ]
  },
  {
    chuong: "Chương 5. Luyện thi",
    bai: []
  }
];
