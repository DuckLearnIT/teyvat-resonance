# Teyvat Resonance — Genshin Impact Mood & Adaptive Music App

Web app nghe nhạc **Genshin Impact (HOYO-MiX)** theo tâm trạng hằng ngày, tách chuẩn nhạc **Có lời** (*Ca khúc hát lời* & *Hợp xướng / Opera*) và **Không lời**, cùng thuật toán tự học gu âm nhạc 8 chiều kiểu Spotify chạy thuần trên trình duyệt (IndexedDB).

- **Live Demo (GitHub Pages)**: https://ducklearnit.github.io/teyvat-resonance/

## Tính năng nổi bật

- **Kho nhạc đầy đủ (~1.989 bản nhạc, 53 album/EP/Single)**: Tổng hợp tự động từ Genshin Impact Wiki API & Apple iTunes Lookup API (bao gồm các bản phát hành từ Mondstadt tới Natlan & Nod-Krai 2026), phát full bài miễn phí qua YouTube Official (`HOYO-MiX - Topic`).
- **Phân loại Có lời / Không lời 2 tầng**:
  - **Nhạc có lời**: tách riêng *Ca khúc hát lời* (`lyrical`: *La vaguelette*, *Emberfire*, *Blazing Heart*, *Passing Memories*...) và *Hợp xướng / Opera Boss* (`choral`: *Polumnia Omnia*, *Rage Beneath the Mountains*, *Saltatio Favillae*...).
  - **Nhạc không lời (`instrumental`)**: xử lý tách riêng chính xác cả các bản `- Instrumental`.
- **Thuật toán học gu kiểu Spotify (`Taste DNA`)**:
  - Vector đặc trưng 8 chiều (`energy`, `valence`, `calmness`, `epicness`, `acousticness`, `melancholy`, `tempo`, `vocalPresence`) học theo từng cú Thả tim (`+2.5`), Nghe trọn bài (`+1.35`), Skip sớm `<15s` (`-1.2`), Không hợp mood (`-3.0`) với suy giảm hàm mũ 14 ngày.
  - Tái xếp hạng đa dạng **MMR**, sắp nhịp **Energy Arc**, thích nghi hàng đợi thời gian thực (`SessionMomentum`), và thanh trượt **Độ khám phá (Discover)**.
  - Lưu bền vững trên trình duyệt bằng **IndexedDB** kèm nút **Export / Import JSON**.

## Phát triển & Cập nhật kho nhạc

```bash
# Cài đặt thư viện
npm install

# Chạy môi trường dev
npm run dev

# Chạy unit tests
npm test

# Cập nhật lại toàn bộ kho nhạc mới từ Genshin Wiki & iTunes
npm run harvest

# Build và deploy lên nhánh gh-pages
npm run deploy
```
