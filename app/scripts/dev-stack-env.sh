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
[[ -d "$1" ]] || fail "No backend directory at $1."
# Resolve symlinks, as dev-stack.sh does, so uv runs in the real checkout.
# Messages name the path as it was given.
backend_dir="$(cd "$1" && pwd -P)"
env_file="${1%/}/.env"
generate='from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())'
# Quote the dir, so the printed command still works when pasted.
printf -v quoted_dir '%q' "$backend_dir"
generate_cmd="(cd $quoted_dir && uv run python -c \"$generate\")"

if [[ -L "$env_file" || -e "$env_file" ]] && [[ ! -f "$env_file" ]]; then
	fail "$env_file is not a regular file. Remove it or make it one, then run again."
fi

if [[ -f "$env_file" ]]; then
	if [[ ! -r "$env_file" ]]; then
		say "Note: cannot read the backend .env, so FRONTEND_URL and FIELD_ENCRYPTION_KEYS were not checked."
		exit 0
	fi
	grep -qx 'FRONTEND_URL=http://localhost:5173' "$env_file" ||
		say "Note: FRONTEND_URL in the backend .env is not http://localhost:5173, so email links open elsewhere."
	# Read it the way the backend does: an optional "export ", the last line
	# wins, quotes and blanks go, and empty comma entries are dropped. Only
	# whether any key is left is kept, never the key itself.
	has_key="$(awk -v quote="'" '
		{ sub(/\r$/, "") }
		/^(export )?FIELD_ENCRYPTION_KEYS=/ {
			value = $0
			sub(/^(export )?FIELD_ENCRYPTION_KEYS=/, "", value)
			gsub("[ \t\"" quote ",]", "", value)
			has = value != ""
		}
		END { print has ? "yes" : "no" }
	' "$env_file")"
	if [[ "$has_key" != yes ]]; then
		say "Note: FIELD_ENCRYPTION_KEYS in the backend .env is missing or empty, so two-factor setup fails."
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

# Write .env with noclobber, readable by its owner only. Opening it then
# fails if anything is at .env by now (a file, a directory or a symlink),
# so a .env made since the check above is never overwritten. A failed run
# removes only a .env it created, so the next run tries again.
umask 077
set -C
created=0
written=0
# The key goes to awk in its environment, not as an argument, so it never
# shows in the process list. The flags are set inside the group, so a
# .env that could not be opened (created stays 0) is told apart from one
# that was opened but not fully written. Bash loses a failed redirect's
# status under "if ! { ...; } 3>file", hence the flags.
{ created=1; KEY="$key" awk '
	/^FRONTEND_URL=/ { print "FRONTEND_URL=http://localhost:5173"; next }
	/^FIELD_ENCRYPTION_KEYS=/ { print "FIELD_ENCRYPTION_KEYS=" ENVIRON["KEY"]; found = 1; next }
	{ print }
	END { if (!found) print "FIELD_ENCRYPTION_KEYS=" ENVIRON["KEY"] }
' "$example" >&3 && written=1; } 2>/dev/null 3>"$backend_dir/.env" || true
if [[ $written -ne 1 ]]; then
	if [[ $created -eq 1 ]]; then
		rm -f "$backend_dir/.env"
		fail "Could not write $env_file. Nothing was left behind."
	fi
	[[ -e "$env_file" || -L "$env_file" ]] &&
		fail "$env_file appeared while the key was generated. It was left as it is."
	fail "Could not create $env_file."
fi
say "Set FIELD_ENCRYPTION_KEYS in the backend .env to a new key"
