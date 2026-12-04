<#
  Deploy do dashboard Menina Dourada para S3 + CloudFront.

  Por que este script existe:
  O bug do HTTP 499 ao clicar no menu vinha de "ChunkLoadError": o index.html era
  cacheado por muito tempo e continuava apontando para chunks já removidos do S3
  (deploy com --delete). A correção definitiva é controlar o Cache-Control:
    - /static/*  -> imutável e cache longo (nomes têm hash, é seguro)
    - index.html -> no-cache (sempre revalida, pega os hashes de chunk novos)
    - demais arquivos -> no-cache por segurança

  Uso (na pasta menina-dourada-dashboard):
    pwsh ./scripts/deploy-dashboard.ps1
#>

$ErrorActionPreference = 'Stop'

$Bucket         = 'menina-dourada-dashboard'
$DistributionId = 'E1ZZ7UL9W2APJL'
$BuildRegion    = 'sa-east-1'   # região do bucket S3
$CfRegion       = 'us-east-1'   # CloudFront é global, API em us-east-1

Write-Host '==> 1/4 Build de produção...' -ForegroundColor Cyan
npm run build
if (-not (Test-Path 'build/index.html')) {
    throw 'Build falhou: build/index.html não encontrado.'
}

Write-Host '==> 2/4 Enviando assets com hash (cache imutável e longo)...' -ForegroundColor Cyan
# Tudo, EXCETO index.html, html e o service worker -> cache de 1 ano, imutável.
# Os arquivos em /static/* têm hash no nome, então é seguro cachear "para sempre".
aws s3 sync build/ "s3://$Bucket" `
    --delete `
    --region $BuildRegion `
    --cache-control 'public, max-age=31536000, immutable' `
    --exclude 'index.html' `
    --exclude '*.html' `
    --exclude 'asset-manifest.json' `
    --exclude 'manifest.json' `
    --exclude 'service-worker.js'

Write-Host '==> 3/4 Enviando index.html e manifests com no-cache...' -ForegroundColor Cyan
# Estes arquivos NÃO têm hash; precisam ser sempre revalidados para que o
# navegador receba imediatamente os novos hashes de chunk após cada deploy.
aws s3 cp build/ "s3://$Bucket" `
    --recursive `
    --region $BuildRegion `
    --exclude '*' `
    --include 'index.html' `
    --include '*.html' `
    --include 'asset-manifest.json' `
    --include 'manifest.json' `
    --include 'service-worker.js' `
    --cache-control 'no-cache, no-store, must-revalidate' `
    --metadata-directive REPLACE

Write-Host '==> 4/4 Invalidando o cache do CloudFront...' -ForegroundColor Cyan
aws cloudfront create-invalidation `
    --distribution-id $DistributionId `
    --paths '/index.html' '/' '/asset-manifest.json' `
    --region $CfRegion | Out-Null

Write-Host 'Deploy concluído com sucesso.' -ForegroundColor Green
Write-Host 'index.html agora é revalidado a cada acesso; os chunks /static/* ficam em cache imutável.' -ForegroundColor Green
