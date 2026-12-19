// Danh mục chương và bài.
// Mỗi bài là một file trong thư mục data/. Muốn thêm bài mới:
//   1) upload file bài (ví dụ data/chuong-1/bai-1.js) lên GitHub
//   2) thêm một dòng { ten: "...", file: "..." } vào đúng chương bên dưới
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
    bai: []
  },
  {
    chuong: "Chương 5. Luyện đề thi thật",
    bai: []
  },
  
];
