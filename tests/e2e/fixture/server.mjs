// Aplicação-fixture local do spike: uma página com um contador.
import { createServer } from 'node:http';

const PORT = Number(process.env.PORT ?? 4173);
const PAGE = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Fixture do spike</title></head>
<body>
  <h1>Contador do spike</h1>
  <p id="valor">0</p>
  <button id="mais" type="button">Somar um</button>
  <script>
    const valor = document.getElementById('valor');
    document.getElementById('mais').addEventListener('click', () => {
      valor.textContent = String(Number(valor.textContent) + 1);
    });
  </script>
</body></html>`;

// PORT=0 pede uma porta livre ao sistema; a linha impressa traz a porta real, que quem sobe a fixture lê.
const server = createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(PAGE);
});
server.listen(PORT, '127.0.0.1', () => console.log(`fixture em http://127.0.0.1:${server.address().port}`));
