-- Cập nhật image_url cho 19 câu có hình vẽ thuộc Đề số 1 → Đề số 10.
-- Ảnh được host trực tiếp trong Next.js: public/quiz-images/De_XX/DeXX_CauYY.png
-- Chạy script này trong Supabase Dashboard -> SQL Editor.

begin;

-- [Đề số 1] Câu 6: Cân nặng của con mèo (như bức tranh dưới đây) là:
update public.questions
set image_url = '/quiz-images/De_01/De01_Cau06.png'
where content like '[Đề số 1] Câu 6:%';

-- [Đề số 1] Câu 17: Quan sát hình vẽ bên (gồm hình vuông ABDE có hai đường chéo cắt nhau tại O và tam 
update public.questions
set image_url = '/quiz-images/De_01/De01_Cau17.png'
where content like '[Đề số 1] Câu 17:%';

-- [Đề số 2] Câu 3: Quan sát hình vẽ bên, đoạn thẳng BE vuông góc với đoạn thẳng:
update public.questions
set image_url = '/quiz-images/De_02/De02_Cau03.png'
where content like '[Đề số 2] Câu 3:%';

-- [Đề số 2] Câu 7: Một mảnh đất có kích thước như hình dưới đây. Vậy diện tích của mảnh đất đó là:
update public.questions
set image_url = '/quiz-images/De_02/De02_Cau07.png'
where content like '[Đề số 2] Câu 7:%';

-- [Đề số 2] Câu 18: Quan sát hình vẽ bên (gồm hình thoi ABCD và hai đường cao AK, BH vuông góc với KC)
update public.questions
set image_url = '/quiz-images/De_02/De02_Cau18.png'
where content like '[Đề số 2] Câu 18:%';

-- [Đề số 3] Câu 5: Hình có 2 góc nhọn, 2 góc tù và 2 cặp cạnh song song là:
update public.questions
set image_url = '/quiz-images/De_03/De03_Cau05.png'
where content like '[Đề số 3] Câu 5:%';

-- [Đề số 3] Câu 17: Quan sát hình vẽ bên (lưới ô vuông có các điểm A, B, C, D, E, G, H), phát biểu nào
update public.questions
set image_url = '/quiz-images/De_03/De03_Cau17.png'
where content like '[Đề số 3] Câu 17:%';

-- [Đề số 4] Câu 4: Trong các hình dưới đây, hình có cặp cạnh song song là:
update public.questions
set image_url = '/quiz-images/De_04/De04_Cau04.png'
where content like '[Đề số 4] Câu 4:%';

-- [Đề số 4] Câu 18: Quan sát hình vẽ bên (hình thoi ABCD có hai đường chéo AC và BD cắt nhau tại E), p
update public.questions
set image_url = '/quiz-images/De_04/De04_Cau18.png'
where content like '[Đề số 4] Câu 18:%';

-- [Đề số 5] Câu 10: Quan sát hình bên và chọn ý đúng:
update public.questions
set image_url = '/quiz-images/De_05/De05_Cau10.png'
where content like '[Đề số 5] Câu 10:%';

-- [Đề số 5] Câu 15: Quan sát hình vẽ bên (đường thẳng IK cắt AB tại O và cắt CD tại P tạo thành hai gó
update public.questions
set image_url = '/quiz-images/De_05/De05_Cau15.png'
where content like '[Đề số 5] Câu 15:%';

-- [Đề số 6] Câu 5: Trong tứ giác ABCD dưới đây có:
update public.questions
set image_url = '/quiz-images/De_06/De06_Cau05.png'
where content like '[Đề số 6] Câu 5:%';

-- [Đề số 7] Câu 5: Trong hình bên, đường thẳng nào song song với đường thẳng BC?
update public.questions
set image_url = '/quiz-images/De_07/De07_Cau05.png'
where content like '[Đề số 7] Câu 5:%';

-- [Đề số 7] Câu 6: Trong các hình dưới đây, hình nào là hình thoi?
update public.questions
set image_url = '/quiz-images/De_07/De07_Cau06.png'
where content like '[Đề số 7] Câu 6:%';

-- [Đề số 8] Câu 8: Quan sát hình bên, tứ giác ABCD có:
update public.questions
set image_url = '/quiz-images/De_08/De08_Cau08.png'
where content like '[Đề số 8] Câu 8:%';

-- [Đề số 8] Câu 15: Quan sát hình vẽ bên (hình thang vuông ABCD có hai góc vuông ở A và D), số cặp cạn
update public.questions
set image_url = '/quiz-images/De_08/De08_Cau15.png'
where content like '[Đề số 8] Câu 15:%';

-- [Đề số 9] Câu 8: Trong các hình sau, hình nào là hình bình hành?
update public.questions
set image_url = '/quiz-images/De_09/De09_Cau08.png'
where content like '[Đề số 9] Câu 8:%';

-- [Đề số 10] Câu 4: Hình bên có mấy góc nhọn?
update public.questions
set image_url = '/quiz-images/De_10/De10_Cau04.png'
where content like '[Đề số 10] Câu 4:%';

-- [Đề số 10] Câu 14: Quan sát bốn đồng hồ ở hình dưới (Đồng hồ A chỉ 3 giờ, Đồng hồ B chỉ 2 giờ, Đồng 
update public.questions
set image_url = '/quiz-images/De_10/De10_Cau14.png'
where content like '[Đề số 10] Câu 14:%';

commit;

-- Kiểm tra kết quả sau khi cập nhật (phải hiện đủ 19 dòng):
select id, left(content, 80) as question, image_url
from public.questions
where image_url like '/quiz-images/%'
order by image_url;
