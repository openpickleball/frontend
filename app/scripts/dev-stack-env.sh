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
		say "Note: FRONTEND_URL in the backend .env is not http://localhost:5173, so email links open elsewhere, and passkeys fail unless WEBAUTHN_ALLOWED_ORIGINS includes http://localhost:5173."
	# Passkeys (frontend#440) work only on the relying party's domain. Empty means openpb.org. A
	# trailing "# comment" and the blanks around the value are not part of it.
	rp_id="$(awk -v quote="'" '
		{ sub(/\r$/, "") }
		/^(export )?WEBAUTHN_RP_ID=/ {
			value = $0
			sub(/^(export )?WEBAUTHN_RP_ID=/, "", value)
			sub(/[ \t]+#.*$/, "", value)
			gsub("[ \t\"" quote "]", "", value)
		}
		END { print value }
	' "$env_file")"
	[[ "$rp_id" == localhost ]] ||
		say "Note: WEBAUTHN_RP_ID in the backend .env is not localhost, so passkeys fail on http://localhost:5173."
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
shown_example="${1%/}/.env.example"
[[ -f "$example" ]] || fail "No $shown_example to create the backend .env from."
[[ -r "$example" ]] || fail "Cannot read $shown_example, so the backend .env was not created."

say "Creating $env_file from .env.example"
key="$(cd "$backend_dir" && uv run --quiet python -c "$generate")" ||
	fail "Could not generate FIELD_ENCRYPTION_KEYS. Try: $generate_cmd"
# A Fernet key is urlsafe base64 of 32 bytes.
[[ "$key" =~ ^[A-Za-z0-9_-]{43}=$ ]] ||
	fail "The generate step did not print a FIELD_ENCRYPTION_KEYS key. Try: $generate_cmd"

# Write .env with noclobber, readable by its owner only. Noclobber refuses
# an existing regular file, and its exclusive create also refuses a
# dangling symlink. Opening a directory fails too. But a device or a
# symlink to one would be opened. So the result counts only if .env is a
# regular file and not a symlink afterwards, and a failed run removes .env
# only when it is such a file, which this run created (the open would have
# failed on one that was already there). Anything else at .env is left as
# it is. Limits: a symlink to a device (such as /dev/stdout or a tty) that
# appears at .env during the uv run receives the file, key included,
# before the run stops. A FIFO that appears then blocks the open until
# something reads it.
umask 077
set -C
opened=0
written=0
# The key goes to awk in its environment, not as an argument, so it never
# shows in the process list. The flags are set inside the group, so a
# .env that could not be opened is told apart from one that was opened
# but not fully written. Bash loses a failed redirect's status under
# "if ! { ...; } 3>file", hence the flags.
{ opened=1; KEY="$key" awk '
	/^FRONTEND_URL=/ { print "FRONTEND_URL=http://localhost:5173"; next }
	/^FIELD_ENCRYPTION_KEYS=/ { print "FIELD_ENCRYPTION_KEYS=" ENVIRON["KEY"]; found = 1; next }
	{ print }
	END { if (!found) print "FIELD_ENCRYPTION_KEYS=" ENVIRON["KEY"] }
' "$example" >&3 && written=1; } 2>/dev/null 3>"$backend_dir/.env" || true
regular_file() { [[ -f "$1" && ! -L "$1" ]]; }
if [[ $opened -eq 1 ]] && ! regular_file "$backend_dir/.env"; then
	fail "$env_file is not a regular file. It appeared while the key was generated and was left as it is."
fi
if [[ $written -ne 1 ]]; then
	if [[ $opened -eq 1 ]]; then
		rm -f "$backend_dir/.env"
		fail "Could not write $env_file. Nothing was left behind."
	fi
	[[ -e "$env_file" || -L "$env_file" ]] &&
		fail "$env_file appeared while the key was generated. It was left as it is."
	fail "Could not create $env_file."
fi
say "Set FIELD_ENCRYPTION_KEYS in the backend .env to a new key"
