// Собирает dist/artifact.html — одностраничную версию для публикации (CSS и JS внутри файла).
import { readFileSync, writeFileSync } from 'node:fs';
const js = readFileSync('dist/assets/app.js', 'utf8').replace(/<\/script/g, '<\\/script');
const css = readFileSync('dist/assets/style.css', 'utf8');
const html = `<title>Хомяк на бирже</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@500;700;800&display=swap">
<style>${css}</style>
<div id="root"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js"></script>
<script>${js}</script>
`;
writeFileSync('dist/artifact.html', html);
console.log('dist/artifact.html', (html.length / 1024).toFixed(1) + ' KB');
