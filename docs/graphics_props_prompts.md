# 나무·바위 소품 9종 스타일 통일 프롬프트 (Gemini · Nano Banana)

작성: 역할 회의(시스템 기획, 게임 라이터, 엔지니어, 그래픽 디자이너) 결과.
대상: `assets/sprites/props/` 9종 (현재 96×96).

## 0. 회의 결론

| 역할 | 의견 |
|---|---|
| 시스템 기획 | 소품은 지도에 가장 많이 깔리는 그림이다. 확대 시 숲과 산이 한눈에 들어와야 지형 구분이 된다. |
| 게임 라이터 | 세계가 '꿈결 같은 전설의 땅'이라면 나무와 바위도 같은 공기여야 한다. 어두운 픽셀 아트는 이야기 분위기를 깬다. |
| 엔지니어 | 파일명과 크기(96px 이상, 투명 배경)만 맞으면 코드 수정은 없다. |
| 그래픽 디자이너 | **현재 소품은 픽셀 아트라 타일·유닛·불가사의의 파스텔 수채 톤과 어긋난다.** 유닛 30장과 같은 손그림 파스텔 스타일로 맞춘다. 외곽선은 얇은 갈색 1~2px로 유닛과 맞춘다. |

**결정**
- 소품 9종을 **파스텔 손그림 스타일로 다시 그린다.** 파일명과 9종 구성은 그대로 둔다.
- 크기는 **256×256으로 생성해 128×128로 줄여 저장**한다. 96px보다 선명하고, 타일(128px)과 맞는다.
  - 코드가 표시 크기를 원본 크기에서 가져오는지 확인 후 적용한다 (아래 4번).
- 도시(`cities/`, 192px 10단계)는 이번 회의 대상에서 뺀다. 원근 있는 등각 스타일이라 따로 다룬다.

## 1. 공통 규칙 (모든 소품 프롬프트 앞에 붙임)

```
Cute hand-painted pastel game sprite in the style of Ragnarok Online, soft painterly brush strokes, gentle warm light, thin 1-2px dark brown outline, light top-down-tilted three-quarter view, single object centered with about 10% margin on all sides, solid pure #00FF00 green background, no ground shadow cast on the background, no text, no border, no frame, one object only.
```

**한국어 메모:** 배경은 반드시 순수 `#00FF00`. 그림자는 바닥에 살짝 깔리는 타원 정도만 허용(유닛 프롬프트와 같은 규칙).

## 2. 소품 9종

파일: `assets/sprites/props/<이름>.png`

| 파일 | 뜻 | 프롬프트 끝에 붙일 설명 |
|---|---|---|
| `broad.png` | 넓은 활엽수 | `a broad leafy deciduous tree with a rounded green canopy, mint and sage greens, short trunk, small pale grass patch at the base` |
| `bush.png` | 관목 | `a low round green shrub bush with soft clustered leaves, mint and sage greens, tiny pastel blossom dots` |
| `cactus.png` | 선인장 | `a small rounded green cactus with two little arms, soft sage green, tiny pink flower on top, sandy base` |
| `fruit.png` | 열매 나무 | `a round fruit tree with a warm brown trunk and soft green canopy, a few orange and peach-colored fruits` |
| `palm.png` | 야자수 | `a slender palm tree with a curved brown trunk and a fan of soft green fronds, a small sandy base` |
| `peak.png` | 눈 덮인 산 | `a rounded gray-lavender mountain peak with a white snowy cap, soft pastel shading, small rocky base` |
| `pine.png` | 소나무 | `a conical evergreen pine tree with layered soft green branches, warm brown trunk, small grass base` |
| `rock.png` | 바위 | `a cluster of two or three rounded gray-tan boulders with soft lavender-gray shading and a few tiny pebbles` |
| `snowpine.png` | 눈 덮인 소나무 | `a conical evergreen pine tree with layered green branches and soft white snow on top of each layer, warm brown trunk` |

## 3. 생성 후 처리 (ImageMagick)

1. 생성된 이미지를 `입력.png`로 저장한다.
2. 초록 배경 제거 (유닛 문서와 같은 방식):
   ```
   magick 입력.png -fuzz 14% -fill none -floodfill +0+0 #00FF00 -transparent #00FF00 -trim +repage 임시.png
   ```
3. 가장 긴 변 기준으로 맞추고 하단 정렬해서 256×256 캔버스에 넣는다:
   ```
   magick 임시.png -resize 240x240 -background none -gravity south -extent 256x256 256.png
   ```
4. 128×128로 줄인다 (타일과 같은 크기):
   ```
   magick 256.png -resize 128x128 props_출력.png
   ```
   이름은 `broad.png`처럼 원래 파일명으로 바꿔 `assets/sprites/props/`에 덮어쓴다.
5. 9장을 한 번에 확인한다:
   ```
   magick montage assets/sprites/props/*.png -tile 5x2 -geometry 120x120+6+6 -background "#2b2b2b" props_check.png
   ```

## 4. 적용 전 확인할 것 (엔지니어)

- 소품이 96px에서 128px로 바뀌면 지도 위 나무 간격이 촘촘해질 수 있다. 축소 상태에서 숲 밀도를 먼저 본다.
- 크기를 96px로 되돌리고 싶으면 3번 마지막 줄을 `-resize 96x96`으로 바꾼다.
- 적용 후 `assets.js`의 `?v=` 값을 올려 캐시를 무효화한다.

## 5. 검수 기준 (그래픽 디자이너)

- 9장의 외곽선 두께와 빛 방향(왼쪽 위)이 같은가
- 확대 화면에서 타일 질감 위에 얹혔을 때 떠 보이지 않는가 (바닥 그림자 흔적 확인)
- 픽셀 아트 잔재(계단 모양 가장자리)가 남아 있지 않은가
- 같은 종이 서로 다른 크기로 보이지 않는가
