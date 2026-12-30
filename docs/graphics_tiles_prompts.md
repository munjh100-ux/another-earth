# 세기 — 지형 타일 128px 리뉴얼 프롬프트 (Gemini · Nano Banana)

작성: 역할 회의(시스템 기획, 게임 라이터, 엔지니어, 그래픽 디자이너) 결과.
대상: `assets/sprites/tiles/` 지형 타일 9종 (현재 64×64 → 128×128).

## 0. 회의 결론

| 역할 | 의견 |
|---|---|
| 시스템 기획 | 지형은 지도 전체 면적을 차지한다. 확대하면 64px 타일이 흐려져 나라 색과 경계가 묻힌다. 128px로 올리면 확대 화면에서도 땅의 종류가 구분된다. |
| 게임 라이터 | 땅은 이야기의 무대다. 사막, 설원, 숲은 한눈에 "어떤 땅"인지 읽혀야 한다. 장면감보다 땅의 질감을 우선한다. |
| 엔지니어 | 파일 이름과 개수를 그대로 지키면 코드 수정이 없다. 타일은 **이어 붙이기(seamless)가 되어야** 한다. 이어짐이 깨지면 격자 무늬가 보인다. 로더 크기 가정만 확인하면 된다. |
| 그래픽 디자이너 | 파스텔 톤을 유지하되 채도를 낮춰 나라 색 테두리와 유닛이 떠 보이지 않게 한다. 타일 가장자리는 어두운 선 없이 부드럽게 맞춘다. |

**결정**
- 지형 타일 9종을 이번 회의의 대상으로 한다. 128×128, 위에서 내려다본 평면 질감, 이어 붙이기 가능.
- 나무·바위 소품(`props/`, 96px 9종)은 이번에는 건드리지 않는다.
- 불가사의 6종 크기 정리와 아이콘 4종 크기 정리는 **새로 그리지 않고** 리사이즈로 처리한다 (아래 4번).

## 1. 공통 규칙 (모든 타일 프롬프트 앞에 붙일 것)

```
Seamless tileable top-down game ground texture, Ragnarok Online inspired hand-painted pastel style, soft painterly brush strokes, low saturation, no outlines on the tile edges, no shadows cast from objects, no text, no border, no frame, perfectly repeatable when placed side by side, square 1:1, subject fills the whole frame.
```

**색 규칙**: 파스텔 톤. 채도는 낮게. 나라 색 테두리와 유닛이 위에 올라가므로 지형 자체는 튀지 않게 한다.

**출력 크기**: 1024×1024로 생성한 뒤, 엔지니어가 128×128로 줄인다.

## 2. 지형 타일 9종

파일: `assets/sprites/tiles/<이름>.png`

| 파일 | 땅 | 프롬프트 끝에 붙일 내용 |
|---|---|---|
| `deep.png` | 깊은 바다 | `deep blue ocean water, gentle soft wave texture, darker navy tones at the center` |
| `ocean_w.png` | 바다 물결 | `light blue ocean water with soft white foam lines, calm wave pattern` |
| `shallow.png` | 얕은 바다 | `turquoise shallow sea water, sandy bottom faintly visible, light ripples` |
| `desert.png` | 사막 | `pale sandy desert ground, tiny sand grains, soft ochre and cream colors` |
| `dunes.png` | 모래 언덕 | `soft sand dunes pattern with gentle curved ridges, warm beige tones` |
| `grass.png` | 초원 | `soft green meadow grass, short grass blades texture, mint and pale green tones` |
| `flowers.png` | 꽃밭 | `green meadow with tiny pastel flowers scattered, pink, lavender and butter yellow dots` |
| `rock_g.png` | 바위 땅 | `gray-green rocky ground with small stones, soft lichen touches, lavender-gray tones` |
| `snow.png` | 설원 | `pale snowy ground with soft white snow texture, faint light blue shadows in the folds` |

## 3. 생성 후 처리 (엔지니어)

1. 파일명을 위 표와 같이 저장한다.
2. 128×128로 줄이기 (ImageMagick):
   ```
   magick input.png -resize 128x128 output.png
   ```
3. **이어짐 확인**: 타일 4장을 2×2로 배치해 경계가 보이는지 본다. 보이면 해당 타일만 다시 생성한다.
   ```
   magick montage input.png input.png input.png input.png -tile 2x2 -geometry +0+0 check.png
   ```
4. `tiles/` 아래 파일을 교체한다. 로더 이름(`tile_<이름>`)은 그대로이므로 코드 수정은 필요 없다.
5. `assets.js`의 `?v=` 값을 올려 캐시를 무효화한다.
6. 확인: 확대 화면(2.3배)에서 땅의 종류가 구분되고, 유닛과 나라 테두리가 잘 보이는지 본다.

## 4. 생성하지 않고 리사이즈로 처리할 것

| 대상 | 현재 | 조치 (ImageMagick) |
|---|---|---|
| `icons/plague.png`, `famine.png`, `golden.png`, `wonders.png` | 326×326 | `magick input.png -resize 186x186 output.png` (다른 아이콘과 크기 통일) |
| `wonders/*.png` 6종 | 408×444 ~ 606×480 | 512×512 캔버스 가운데, 바닥선을 맞춘다: `magick input.png -background none -gravity south -extent 512x512 -resize 512x512 output.png` |

**주의**: 불가사의 6종은 바닥선이 제각각이므로, 같은 캔버스에 넣은 뒤 지도에서 나란히 놓고 확인한다.

## 5. 다음 회의 전에 확인할 것

- 타일 128px이 확대 화면에서 과하게 선명하지 않은지 본다. 흐림이 부족하면 프롬프트의 `soft painterly`를 강하게 한다.
- 나무·바위 소품(`props/`, 96px)을 다음 회의에서 같은 규칙으로 바꿀지 정한다.
