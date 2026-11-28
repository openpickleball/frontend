#!/usr/bin/env bash
# The backend .env step of dev-stack.sh.
#
# Usage: dev-stack-env.sh BACKEND_DIR
#
# With no .env, creates it from .env.example, pointed at this app
# (FRONTEND_URL) and with a freshly generated FIELD_ENCRYPTION_KEYS.
# An existing .env is never changed: it only gets notes.

set -euo pipefail

say() { printf '\033[1m[stack]\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31m[stack]\033[0m %s\n' "$*" >&2; exit 1; }

[[ $# -eq 1 ]] || fail "Usage: dev-stack-env.sh BACKEND_DIR"
backend_dir="$1"
env_file="$backend_dir/.env"
generate='from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())'
generate_cmd="(cd $backend_dir && uv run python -c \"$generate\")"

if [[ -f "$env_file" ]]; then
	grep -qx 'FRONTEND_URL=http://localhost:5173' "$env_file" ||
		say "Note: FRONTEND_URL in the backend .env is not http://localhost:5173, so email links open elsewhere."
	# The last line wins, as in the backend's settings. Quotes are stripped there too.
	key="$(grep '^FIELD_ENCRYPTION_KEYS=' "$env_file" | tail -n 1 | cut -d= -f2-)" || true
	key="${key//[\"\' ]/}"
	if [[ -z "$key" ]]; then
		say "Note: FIELD_ENCRYPTION_KEYS in the backend .env is empty, so two-factor setup fails."
		say "Generate a key with: $generate_cmd"
		say "Then set it in $env_file."
	fi
	exit 0
fi

example="$backend_dir/.env.example"
[[ -f "$example" ]] || fail "No $example to create the backend .env from."

say "Creating $env_file from .env.example"
key="$(cd "$backend_dir" && uv run --quiet python -c "$generate")" ||
	fail "Could not generate FIELD_ENCRYPTION_KEYS. Try: $generate_cmd"
# A Fernet key is urlsafe base64 of 32 bytes.
[[ "$key" =~ ^[A-Za-z0-9_-]{43}=$ ]] ||
	fail "The generate step did not print a FIELD_ENCRYPTION_KEYS key. Try: $generate_cmd"

# Write a private temp file next to .env, then move it into place, so a
# failed run leaves no .env behind and the next run tries again.
umask 077
tmp="$(mktemp "$backend_dir/.env.XXXXXX")"
trap 'rm -f "$tmp"' EXIT
awk -v key="$key" '
	/^FRONTEND_URL=/ { print "FRONTEND_URL=http://localhost:5173"; next }
	/^FIELD_ENCRYPTION_KEYS=/ { print "FIELD_ENCRYPTION_KEYS=" key; found = 1; next }
	{ print }
	END { if (!found) print "FIELD_ENCRYPTION_KEYS=" key }
' "$example" >"$tmp"
chmod 600 "$tmp"
mv "$tmp" "$env_file"
trap - EXIT
say "Set FIELD_ENCRYPTION_KEYS in the backend .env to a new key"
