# 四季操作提示清理

移除显性教学文案，保留箭头、导航、交互与无障碍描述。

## worlds-site/src/Homes.jsx:12

原片段：
```jsx
onPointerDownCapture={()=>setInteracted(true)}
```
修改后：
```jsx
aria-describedby="spring-flow-description" onPointerDownCapture={()=>setInteracted(true)}
```
理由：减少显性操作说明；必要操作名称通过无障碍属性提供。

## worlds-site/src/Homes.jsx:12

原片段：
```jsx
<small>{en?'Click or press and drag to make the colours flow.':'点击或按住拖动，让色彩流动。'}</small>
```
修改后：
```jsx
<span id="spring-flow-description" hidden>{en?'Click or press and drag to make the colours flow.':'点击或按住拖动，让色彩流动。'}</span>
```
理由：减少显性操作说明；必要操作名称通过无障碍属性提供。

## worlds-site/src/Homes.jsx:32

原片段：
```jsx
<span>{en?'SCROLL DOWN TO TURN THE PAGE':'下滑，翻开这一面'} <span>↓</span></span>
```
修改后：
```jsx
<span aria-hidden="true"><span>↓</span></span>
```
理由：减少显性操作说明；必要操作名称通过无障碍属性提供。

## worlds-site/src/Homes.jsx:34

原片段：
```jsx
<button className="summer-back-zone" onClick={()=>scrollToFace(false)}>{en?'↑ SCROLL UP TO RETURN':'↑ 上滑，翻回正面'}</button>
```
修改后：
```jsx
<button className="summer-back-zone" onClick={()=>scrollToFace(false)} aria-label={en?'Return to the front of the page':'返回正面'}><span aria-hidden="true">↑</span></button>
```
理由：减少显性操作说明；必要操作名称通过无障碍属性提供。

## worlds-site/src/Homes.jsx:39

原片段：
```jsx
<span>move a little, remember a little</span>
```
修改后：
```jsx
(删除该文字节点)
```
理由：减少显性操作说明；必要操作名称通过无障碍属性提供。

## worlds-site/src/Homes.jsx:39

原片段：
```jsx
<a className="winter-scroll" href="#winter-journal">{lang==='en'?'Scroll to unfold':'向下，慢慢展开'} <span>↓</span></a>
```
修改后：
```jsx
<a className="winter-scroll" href="#winter-journal" aria-label={lang==='en'?'Open the journal below':'前往下方的碎碎念'}><span aria-hidden="true">↓</span></a>
```
理由：减少显性操作说明；必要操作名称通过无障碍属性提供。

## worlds-site/src/AutumnFilm.jsx:54

原片段：
```jsx
en?'NEGATIVE / click to return':'底片 · 点击回到原色'
```
修改后：
```jsx
en?'NEGATIVE':'底片'
```
理由：减少显性操作说明；必要操作名称通过无障碍属性提供。

## worlds-site/src/AutumnFilm.jsx:54

原片段：
```jsx
en?'ORIGINAL / click for negative':'原色 · 点击切换底片'
```
修改后：
```jsx
en?'ORIGINAL':'原色'
```
理由：减少显性操作说明；必要操作名称通过无障碍属性提供。

## 验证
- Vite 构建通过。
- Astro 33 页构建通过。
- 浏览器核对四季首页，显性提示已移除；箭头保留无障碍名称。
- 夏季翻页点击仍触发滚动与旋转；未修改交互算法。
- 五个小空间保持返回首页入口。
- 截图：spring.jpg。
