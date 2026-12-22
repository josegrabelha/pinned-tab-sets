#!/usr/bin/env bash
set -euo pipefail

# Packages the local files in this folder. The originals are never modified:
# everything is copied to a temporary folder and minified there.
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEP_DIR="$SRC_DIR/deploy"

# All files
allfiles=(
    "img"
    "lib"
    "_locales"
    "js/dom.js"
    "js/edit.js"
    "js/functions.js"
    "js/height.js"
    "js/i18n.js"
    "js/import.js"
    "js/import_page.js"
    "js/list.js"
    "js/prefs.js"
    "js/tooltip.js"
    "js/popup.js"
    "js/service_worker.js"
    "js/sorting.js"
    "js/theme.js"
    "js/welcome.js"
    "css/main.css"
    "LICENSE"
    "README.md"
    "import.html"
    "popup.html"
    "welcome.html"
    "manifest.json"
)

echo "Creating deployment files."

BUILD_DIR="$(mktemp -d)"
trap 'rm -rf "${BUILD_DIR:?}"' EXIT

mkdir -p "$DEP_DIR"
# Keep the generated packages out of git
echo "*" > "$DEP_DIR/.gitignore"

echo "Copying local files."
for file in "${allfiles[@]}"; do
    [[ ! -e "$SRC_DIR/$file" ]] && {
        echo "ERROR: missing [$file]"
        exit 1
    }
    mkdir -p "$BUILD_DIR/$(dirname "$file")"
    cp -R "$SRC_DIR/$file" "$BUILD_DIR/$file"
done

cd "$BUILD_DIR"

# Join each script with the modules it imports, so that the browser loads one
# file per page. The modules are not needed in the packages after that.
for entry in popup import_page welcome service_worker; do
    npx --silent esbuild "js/$entry.js" --log-level=error --bundle --format=esm --charset=utf8 --allow-overwrite --outfile="js/$entry.js" || {
        echo "Failed to bundle js/$entry.js"
        exit 1
    }
done
for module in dom edit functions height i18n import list prefs sorting tooltip; do
    rm "js/$module.js"
done
allfiles=($(for file in "${allfiles[@]}"; do [[ -e "$file" ]] && echo "$file"; done))

for file in "${allfiles[@]}"; do
    case "${file##*.}" in
        js) npx --silent terser "$file" --log-level=error --compress --mangle --comments false -o "$file" || {
            echo "Failed to minify $file"
            exit 1
        } ;;
        css) npx --silent esbuild "$file" --log-level=error --minify --allow-overwrite --outfile="$file" || {
            echo "Failed to minify $file"
            exit 1
        } ;;
        html | htm) npx --silent html-minifier-terser --collapse-whitespace --remove-comments --minify-css true --minify-js true "$file" -o "$file" || {
            echo "Failed to minify $file"
            exit 1
        } ;;
    esac
done

for brwsr in firefox chrome edge; do
    echo "Creating deploy file for $brwsr."
    cp -f "$SRC_DIR/manifest-${brwsr}.json" "manifest.json" || {
        echo "Failed to copy manifest-${brwsr}.json"
        exit 1
    }
    ver="v$(awk -F\" '/^[[:space:]]*"version"[[:space:]]*:/ { print $4; exit }' manifest.json)" || {
        echo "Failed to extract the version from manifest.json"
        exit 1
    }
    out="$DEP_DIR/${brwsr}.${ver}.zip"
    rm -f "$out"
    zip -qr "$out" "${allfiles[@]}" -x "*.DS_Store" -x "__MACOSX/*" || {
        echo "Failed to create ${brwsr}.zip"
        exit 1
    }
done

echo "All files created successfully in $DEP_DIR"
