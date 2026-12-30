# 세기 — 그래픽 리뉴얼 프롬프트 (Gemini · Nano Banana)

작성: 역할 회의(시스템 기획, 게임 라이터, 엔지니어, 그래픽 디자이너) 결과.
대상: 지도 위에서 움직이는 **유닛 30장** (교역 상인 육상 10 · 교역 배 해상 10 · 전투 병사 10).

## 0. 회의 결론

| 역할 | 의견 |
|---|---|
| 시스템 기획 | 한 시대가 바뀔 때 유닛이 한눈에 달라 보여야 한다. 10단계가 같은 실루엣 규칙을 따라야 진행이 읽힌다. |
| 게임 라이터 | 교역과 전쟁은 이야기의 장면이다. 상인은 짐과 물건으로, 병사는 그 시대의 무기로 말하게 한다. |
| 엔지니어 | 파일 이름과 개수(`trade_l_0~9`, `trade_s_0~9`, `war_0~9`)를 그대로 지키면 코드 수정이 없다. 투명 처리는 #00FF00 배경 제거로 한다. |
| 그래픽 디자이너 | 지도에서 유닛이 뜨는 이유는 **외곽선 부족, 발 밑 그림자 불일치, 배경과 같은 채도** 때문이다. 굵은 어두운 외곽선, 발 밑 접지 그림자, 옆모습(오른쪽 향함)을 모든 유닛에 공통으로 넣는다. |

**우선순위**
1. 전투 병사 `war_0~9` (전쟁 장면에서 가장 눈에 띔)
2. 교역 상인 육상 `trade_l_0~9`
3. 교역 배 해상 `trade_s_0~9`
4. 지형 타일 128×128 세트 (보류: 도시 192px과 해상도 차이가 큼. 이번 회의에서는 결정하지 않음)

## 1. 공통 규칙 (모든 프롬프트 앞에 붙일 것)

```
Cute pastel 2D game sprite, Ragnarok Online inspired hand-painted style, bold dark brown outline (about 2px), soft cel shading, small soft contact shadow under the feet, side view facing right, slight 3/4 angle, flat solid #00FF00 background, subject centered and filling about 70% of the frame with at least 10% margin, no text, no ground, no background scenery, no logo.
```

**색 규칙**: 복숭아, 민트, 라벤더, 버터 옐로 계열. 채도는 낮게. 초록·파랑 배경에 묻히지 않도록 외곽선은 짙은 갈색으로 한다.

**출력 크기**: 1024×1024로 생성한 뒤, 엔지니어가 투명 처리 후 256×256으로 줄인다.

## 2. 전투 병사 `war_0~9` (우선순위 1)

파일: `assets/sprites/units/war_<번호>.png`

각 프롬프트 = 공통 규칙 + 아래 줄

| 번호 | 시대 느낌 | 프롬프트 끝에 붙일 내용 |
|---|---|---|
| war_0 | 석기 | `a young caveman warrior holding a wooden club and a small round stone shield, simple animal-skin clothes` |
| war_1 | 청동 초기 | `a spear hunter with a leather helmet and a round wooden shield, short tunic` |
| war_2 | 청동기 | `a bronze swordsman with a bronze helmet and a round bronze shield, red crest on helmet` |
| war_3 | 철기 | `an iron-age archer with a long bow and a quiver, light leather armor` |
| war_4 | 고대 | `a pikeman in a crested helmet, long spear held upright, metal breastplate` |
| war_5 | 중세 | `a knight-at-arms in chain mail with a kite shield and a long sword` |
| war_6 | 르네상스 | `a musketeer with a wide-brim hat and a long musket, feathered plume` |
| war_7 | 산업 | `a rifleman in a steel helmet and a dark blue uniform, brass buttons` |
| war_8 | 현대 | `a modern soldier with a green helmet and an assault rifle, tactical vest` |
| war_9 | 우주 | `a space soldier in a sleek white armor suit with a glowing visor and a blaster` |

## 3. 교역 상인 육상 `trade_l_0~9` (우선순위 2)

파일: `assets/sprites/units/trade_l_<번호>.png`

| 번호 | 프롬프트 끝에 붙일 내용 |
|---|---|
| trade_l_0 | `a traveling merchant carrying a bundle of goods on his back, a small cloth sack` |
| trade_l_1 | `a donkey with two woven sacks on its sides, a merchant leading it by the rope` |
| trade_l_2 | `a wooden ox cart loaded with clay pots and grain sacks, a sturdy ox` |
| trade_l_3 | `a two-wheeled wooden cart with bundled cloth and spice jars` |
| trade_l_4 | `a covered wagon with a cream canvas roof, crates of goods on the back` |
| trade_l_5 | `a horse-drawn caravan wagon with colorful banners and a coin pouch` |
| trade_l_6 | `an iron-banded merchant wagon with lantern and barrels, a team of two horses` |
| trade_l_7 | `a small steam-powered cargo wagon with a brass chimney and round wheels` |
| trade_l_8 | `an electric delivery truck with pastel panels and cargo containers` |
| trade_l_9 | `a hover cargo cart floating just above the ground, glowing blue thrusters, crates of goods` |

## 4. 교역 배 해상 `trade_s_0~9` (우선순위 3)

파일: `assets/sprites/units/trade_s_<번호>.png`

| 번호 | 프롬프트 끝에 붙일 내용 |
|---|---|
| trade_s_0 | `a simple reed raft with a bundle of goods on top, one oar` |
| trade_s_1 | `a wooden dugout canoe with woven baskets, paddle` |
| trade_s_2 | `a small wooden boat with one square sail and a rope` |
| trade_s_3 | `a small sailboat with a triangular sail and a wooden hull` |
| trade_s_4 | `a caravel with two masts and cream sails, colorful pennant` |
| trade_s_5 | `a galleon with three masts, round stern, and red flag` |
| trade_s_6 | `a steamship with a brass funnel and a paddle wheel, puffs of white smoke` |
| trade_s_7 | `a motor cargo ship with stacked crates on deck and a small bridge` |
| trade_s_8 | `a container ship with colorful stacked containers and a radar mast` |
| trade_s_9 | `a sleek hover cargo ship floating over the water with a soft blue glow beneath` |

**주의**: 배는 물결 위를 흔들며 움직이므로, 바닥선이 그림 아래쪽 1/4 지점에 오도록 한다. 프롬프트에 `flat waterline near the bottom`을 추가하면 좋다.

## 5. 생성 후 처리 (엔지니어)

1. 파일명을 위 표와 같이 저장한다.
2. 배경 제거 (ImageMagick):
   ```
   magick input.png -fuzz 14% -fill none -floodfill +0+0 #00FF00 -background none -gravity center -extent 1024x1024 -resize 256x256 output.png
   ```
3. `assets/sprites/units/` 아래 파일을 교체한다. `assets.js`의 로더 이름은 그대로 두므로 코드 수정은 필요 없다.
4. `assets.js`의 `?v=` 값을 올려 캐시를 무효화한다.
5. 확인: 같은 시대 단계의 병사와 상인이 지도에서 발 밑이 땅에 붙어 보이는지 확대 화면(1.25배 이상)에서 본다.

## 6. 다음 회의 전에 확인할 것

- 시대 단계(0~9)와 실제 `visualTierOf` 결과가 맞는지 확인한다. 맞지 않으면 프롬프트 번호 설명을 바꾼다.
- 지형 타일 128×128 세트는 별도 회의에서 결정한다.
