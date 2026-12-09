#!/usr/bin/env bash
# ============================================================================
#  نشر رابط قصير لموقع «سبائك الفخامة» على GitHub Pages
#  الافتراضي:  https://osa60x.github.io/s/     (أقصر شكل ممكن على github.io)
#  مع نطاق:    DOMAIN=sbk.sa ./deploy-short-link.sh  → https://sbk.sa/
#
#  المتطلبات: gh (GitHub CLI) مسجّل بصلاحية كتابة (repo + pages)
#  الاستخدام:
#      bash deploy-short-link.sh              # نشر على مستودع باسم s
#      REPO=sfgold bash deploy-short-link.sh  # لو كان الاسم s محجوزاً
#      DOMAIN=sbk.sa bash deploy-short-link.sh
#      DRY=1 bash deploy-short-link.sh        # بناء محلي فقط بلا نشر
# ============================================================================
set -euo pipefail

OWNER="${OWNER:-Osa60x}"
REPO="${REPO:-s}"
DOMAIN="${DOMAIN:-}"
SRC_REPO="${SRC_REPO:-Osa60x/SF.Gold}"
BRANCH="main"
DRY="${DRY:-0}"

say()  { printf '\033[1;33m▸ %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32m✓ %s\033[0m\n' "$*"; }
die()  { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
SITE="$WORK/site"
mkdir -p "$SITE"

# ── 1) جلب نسخة الموقع الحالية (بدون git history) ──────────────────────────
say "تنزيل نسخة الموقع من $SRC_REPO"
gh api "repos/$SRC_REPO/tarball/$BRANCH" > "$WORK/src.tgz" \
  || die "تعذّر تنزيل الموقع — تحقّق من صلاحية القراءة"
tar -xzf "$WORK/src.tgz" -C "$SITE" --strip-components=1
[ -f "$SITE/index.html" ] || die "index.html غير موجود في الأرشيف"
ok "تم تنزيل $(du -sh "$SITE" | cut -f1) من الملفات"

# ── 2) ترقيع الروابط: مانيفست + sitemap + robots + canonical ───────────────
say "تعديل المانيفست والـ sitemap لتعمل الروابط القصيرة"
python3 - "$SITE" "$DOMAIN" "$OWNER" "$REPO" <<'PY'
import json, os, re, sys
site, domain, owner, repo = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
base = f"https://{domain}/" if domain else f"https://{owner.lower()}.github.io/{repo}/"

m = os.path.join(site, "site.webmanifest")
if os.path.exists(m):
    d = json.load(open(m, encoding="utf-8"))
    d["start_url"] = "./#collections"      # التطبيق المثبّت يفتح على المجموعات
    d["scope"] = "./"
    d["id"] = "./"
    json.dump(d, open(m, "w", encoding="utf-8"), ensure_ascii=False, indent=2)

open(os.path.join(site, "sitemap.xml"), "w", encoding="utf-8").write(
    '<?xml version="1.0" encoding="UTF-8"?>\n'
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    f'  <url><loc>{base}</loc><changefreq>daily</changefreq></url>\n'
    '</urlset>\n')

robots = os.path.join(site, "robots.txt")
if os.path.exists(robots):
    txt = open(robots, encoding="utf-8").read()
    txt = re.sub(r"(?m)^Sitemap:.*$\n?", "", txt).rstrip() + f"\nSitemap: {base}sitemap.xml\n"
    open(robots, "w", encoding="utf-8").write(txt)

idx = os.path.join(site, "index.html")
html = open(idx, encoding="utf-8").read()
for prop in ("og:url",):
    if f'property="{prop}"' not in html:
        html = html.replace(
            '<meta property="og:type"',
            f'<meta property="{prop}" content="{base}#collections">\n<meta property="og:type"', 1)
if 'rel="canonical"' not in html:
    html = html.replace("</title>",
        f'</title>\n<link rel="canonical" href="{base}">', 1)
open(idx, "w", encoding="utf-8").write(html)

# CNAME للنطاق الخاص + 404 يعيد التوجيه للحفاظ على الروابط القديمة
if domain:
    open(os.path.join(site, "CNAME"), "w").write(domain + "\n")
    open(os.path.join(site, "404.html"), "w", encoding="utf-8").write(
        "<!doctype html><meta charset=utf-8><title>سبائك الفخامة</title>"
        f'<script>location.replace("{base}#collections")</script>'
        f'<meta http-equiv="refresh" content="0;url={base}#collections">')

open(os.path.join(site, "README.md"), "w", encoding="utf-8").write(
    "# سبائك الفخامة — الرابط القصير\n\n"
    f"الرابط الرسمي: {base}\n\n"
    f"هذا المستودع نسخة منشورة من [{owner}/SF.Gold](https://github.com/{owner}/SF.Gold).\n"
    "النسخة الأصلية هي المرجع؛ هذا المستودع للرابط القصير فقط.\n")
print("patched:", base)
PY
ok "تم الترقيع"

# ── 3) وضع تجريبي: خدمة محلية للتحقق فقط ───────────────────────────────────
if [ "$DRY" = "1" ]; then
  say "وضع تجريبي — تحقّق محلي"
  (cd "$SITE" && exec python3 -m http.server 8123 --bind 127.0.0.1) >/dev/null 2>&1 &
  SRV=$!; trap 'kill $SRV 2>/dev/null || true' EXIT; sleep 1.5
  for u in / /index.html /site.webmanifest /sw.js; do
    printf '   %-20s %s\n' "$u" "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:8123$u")"
  done
  grep -c 'id="collections"' "$SITE/index.html" | xargs echo "   #collections موجود:"
  ok "النسخة صالحة — الملفات في $SITE (تُحذف عند الخروج)"
  exit 0
fi

# ── 4) التحقق من صلاحية الكتابة ────────────────────────────────────────────
say "التحقق من صلاحيات GitHub"
LOGIN="$(gh api user --jq .login 2>/dev/null)" || die "GitHub CLI غير مسجّل"
[ "$LOGIN" = "$OWNER" ] || say "ملاحظة: الحساب المسجّل هو $LOGIN وليس $OWNER"
gh api "repos/$SRC_REPO" --jq .permissions.push 2>/dev/null | grep -q true \
  || die "لا توجد صلاحية كتابة. أعِد ربط GitHub في Arena ثم شغّل السكربت."
ok "الصلاحيات جاهزة ($LOGIN)"

# ── 5) إنشاء المستودع إن لم يكن موجوداً ────────────────────────────────────
if gh api "repos/$OWNER/$REPO" >/dev/null 2>&1; then
  say "المستودع $OWNER/$REPO موجود — سيتم التحديث"
else
  say "إنشاء المستودع $OWNER/$REPO"
  gh repo create "$OWNER/$REPO" --public \
    --description "سبائك الفخامة — الرابط القصير (نسخة من SF.Gold)" \
    || die "تعذّر إنشاء المستودع — غالباً صلاحية إنشاء المستودعات غير ممنوحة"
fi

# ── 6) الرفع ───────────────────────────────────────────────────────────────
say "رفع الملفات إلى $OWNER/$REPO:$BRANCH"
cd "$SITE"
git init -q -b "$BRANCH"
git config user.name  "$LOGIN"
git config user.email "$LOGIN@users.noreply.github.com"
git add -A
git commit -q -m "deploy: رابط قصير لموقع سبائك الفخامة"
git remote add origin "https://github.com/$OWNER/$REPO.git"
git push -q -f origin "$BRANCH"
ok "تم الرفع"

# ── 7) تفعيل GitHub Pages ──────────────────────────────────────────────────
say "تفعيل GitHub Pages"
if gh api "repos/$OWNER/$REPO/pages" >/dev/null 2>&1; then
  ok "الصفحات مفعّلة مسبقاً"
else
  gh api -X POST "repos/$OWNER/$REPO/pages" \
    -f "source[branch]=$BRANCH" -f "source[path]=/" -f build_type=legacy >/dev/null \
    || die "تعذّر تفعيل الصفحات — تحتاج صلاحية pages:write"
  ok "تم التفعيل"
fi

# ── 8) الانتظار حتى يصبح الرابط حياً ───────────────────────────────────────
URL="https://$DOMAIN/" ; [ -n "$DOMAIN" ] || URL="https://$OWNER.github.io/$REPO/"
say "انتظار النشر: $URL"
for i in $(seq 1 40); do
  code="$(curl -s -o /dev/null -w '%{http_code}' -L "$URL" || true)"
  if [ "$code" = "200" ]; then ok "الرابط حيّ: $URL"; break; fi
  sleep 6
done
[ "${code:-}" = "200" ] || say "لم يصبح حياً بعد — راجع: gh api repos/$OWNER/$REPO/pages/builds/latest"

echo
ok "انتهى. الرابط الرسمي: ${URL}#collections"
