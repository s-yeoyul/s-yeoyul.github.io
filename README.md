# s-yeoyul.github.io

테마도, 외부 패키지도 없이 직접 만든 정적 사이트입니다. Node.js(20 이상)만 있으면 됩니다.

## 구조

```
posts/              글 (YYYY-MM-DD-slug.md)
site.json           이름, 소개, 링크, 메뉴, 홈 화면 섹션
templates/pages.mjs 페이지 HTML (레이아웃, 홈, 글 목록, 글)
static/             그대로 복사되는 파일 (css, js, images)
src/
  build.mjs         생성기: posts + templates → _site/
  markdown.mjs      Markdown → HTML 변환기
  highlight.mjs     코드 하이라이터 (c, python, bash, asm, js)
  serve.mjs         로컬 미리보기 서버 (자동 새로고침)
  util.mjs          front matter, 날짜, 이스케이프 등
```

## 글 쓰기

`posts/2025-08-01-my-post.md`를 만들면 `/my-post/` 주소로 나갑니다.

```markdown
---
title: "My Post"
tags: [security, linux]      # 선택
description: "목록/검색용 요약"  # 선택, 없으면 첫 문단
published: false             # 선택, 임시 글
---

# 첫 번째 섹션
본문...
```

- 본문의 `#`은 섹션 제목이 됩니다. 페이지 제목은 front matter의 `title`입니다.
- `##`까지의 제목은 넓은 화면에서 오른쪽 목차로 나옵니다.
- 코드 블록에 vim처럼 줄 번호가 붙어 있으면, 번호는 왼쪽 여백 칸으로 빠집니다. 그래서 복사할 때 번호가 함께 복사되지 않아요.

## 미리보기 / 빌드

```bash
npm run dev        # http://localhost:4000, 저장하면 자동 새로고침
npm run drafts     # published: false 글도 보기
npm run build      # _site/ 생성
```

## 배포

`master`에 push하면 `.github/workflows/deploy.yml`이 빌드해서 GitHub Pages에 올립니다.
(저장소 Settings → Pages → Source를 **GitHub Actions**로 설정해야 합니다.)
