set -euo pipefail
test "$GITHUB_ACTIONS" = true
test -n "$PG_CONTAINER"
d="$(mktemp -d)"
trap 'rm -rf "$d"' EXIT
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=C100 synthetic CA' -addext 'basicConstraints=critical,CA:TRUE' -keyout "$d/ca.key" -out "$d/ca.crt" >/dev/null 2>&1
openssl req -newkey rsa:2048 -nodes -subj '/CN=c100-db.test' -keyout "$d/server.key" -out "$d/server.csr" >/dev/null 2>&1
printf 'subjectAltName=DNS:c100-db.test\nextendedKeyUsage=serverAuth\n' > "$d/ext"
openssl x509 -req -in "$d/server.csr" -CA "$d/ca.crt" -CAkey "$d/ca.key" -CAcreateserial -days 1 -extfile "$d/ext" -out "$d/server.crt" >/dev/null 2>&1
docker cp "$d/server.key" "$PG_CONTAINER:/tmp/c100-server.key"
docker cp "$d/server.crt" "$PG_CONTAINER:/tmp/c100-server.crt"
docker exec -u 0 "$PG_CONTAINER" chown postgres:postgres /tmp/c100-server.key /tmp/c100-server.crt
docker exec -u 0 "$PG_CONTAINER" chmod 600 /tmp/c100-server.key
docker exec "$PG_CONTAINER" psql -U c99 -d c99_owner_fixture -v ON_ERROR_STOP=1 -c "ALTER SYSTEM SET ssl_cert_file='/tmp/c100-server.crt'"
docker exec "$PG_CONTAINER" psql -U c99 -d c99_owner_fixture -v ON_ERROR_STOP=1 -c "ALTER SYSTEM SET ssl_key_file='/tmp/c100-server.key'"
docker exec "$PG_CONTAINER" psql -U c99 -d c99_owner_fixture -v ON_ERROR_STOP=1 -c "ALTER SYSTEM SET ssl='on'"
docker exec "$PG_CONTAINER" psql -U c99 -d c99_owner_fixture -v ON_ERROR_STOP=1 -c 'SELECT pg_reload_conf()'
for i in $(seq 1 20); do
  test "$(docker exec "$PG_CONTAINER" psql -U c99 -d c99_owner_fixture -Atc 'SHOW ssl')" = on && break
  sleep 1
done
test "$(docker exec "$PG_CONTAINER" psql -U c99 -d c99_owner_fixture -Atc 'SHOW ssl')" = on
printf '127.0.0.1 c100-db.test c100-wrong.test\n' | sudo tee -a /etc/hosts >/dev/null
NODE_EXTRA_CA_CERTS="$d/ca.crt" node --import tsx tests/integration/c100-tls-postgres.ts trusted
env -u NODE_EXTRA_CA_CERTS node --import tsx tests/integration/c100-tls-postgres.ts untrusted
