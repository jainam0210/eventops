#!/bin/bash
# =============================================================================
# API Smoke Test Script — EventOps
#
# Runs against a locally running backend that is connected to a DISPOSABLE database.
# It never reads backend/.env. Every value must be supplied explicitly:
#
#   SMOKE_BASE_URL=http://localhost:5000 \
#   SMOKE_MONGO_URI=mongodb://127.0.0.1:27017/eventops_smoke_test \
#   SMOKE_CONFIRM_DISPOSABLE_DB=yes \
#   SMOKE_ADMIN_EMAIL=<seeded admin email> SMOKE_ADMIN_PASSWORD=<seeded admin password> \
#   ./scripts/testAPIs.sh
#
# The backend under test must be started with MONGO_URI set to the same SMOKE_MONGO_URI.
# Records created by this run carry a unique run id; cleanup deletes only those exact records.
# =============================================================================

fail_config() { echo "Refusing to run: $1" >&2; exit 2; }

[ -n "${SMOKE_BASE_URL:-}" ] || fail_config "SMOKE_BASE_URL is not set"
[ -n "${SMOKE_MONGO_URI:-}" ] || fail_config "SMOKE_MONGO_URI is not set"
[ -n "${SMOKE_ADMIN_EMAIL:-}" ] || fail_config "SMOKE_ADMIN_EMAIL is not set"
[ -n "${SMOKE_ADMIN_PASSWORD:-}" ] || fail_config "SMOKE_ADMIN_PASSWORD is not set"
[ "${SMOKE_CONFIRM_DISPOSABLE_DB:-}" == "yes" ] || fail_config "set SMOKE_CONFIRM_DISPOSABLE_DB=yes to confirm the database is disposable"

case "$SMOKE_BASE_URL" in
  http://localhost:*|http://127.0.0.1:*) ;;
  *) fail_config "SMOKE_BASE_URL must point to a local server (http://localhost:<port> or http://127.0.0.1:<port>)" ;;
esac
case "$SMOKE_MONGO_URI" in
  mongodb://localhost[:/]*|mongodb://127.0.0.1[:/]*) ;;
  *) fail_config "SMOKE_MONGO_URI must be a local mongodb:// URI" ;;
esac
SMOKE_DB_NAME="${SMOKE_MONGO_URI#mongodb://*/}"
SMOKE_DB_NAME="${SMOKE_DB_NAME%%\?*}"
shopt -s nocasematch
if [[ "$SMOKE_DB_NAME" == "$SMOKE_MONGO_URI" || ! "$SMOKE_DB_NAME" =~ (test|smoke) ]]; then
  fail_config "the database name in SMOKE_MONGO_URI must contain 'test' or 'smoke' (got '${SMOKE_DB_NAME}')"
fi
shopt -u nocasematch

BASE="$SMOKE_BASE_URL"
RUN_ID="$(date +%s)$RANDOM"
PART_EMAIL="smoke${RUN_ID}@students.iiit.ac.in"
PART_PASSWORD="Smoke-${RUN_ID}-pw"
ORG_MANUAL_EMAIL="smokeorg${RUN_ID}@iiit.ac.in"
ORG_MANUAL_PASSWORD="SmokeOrg-${RUN_ID}"
ORG_AUTO_NAME="Smoke Auto ${RUN_ID}"
ORG_AUTO_EMAIL=""
PASS=0
FAIL=0
TOTAL=0

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

json_get() {
  echo "$1" | node -e "
    let d=''; process.stdin.on('data',c=>d+=c); process.stdin.on('end',()=>{
      try { const o=JSON.parse(d); const v=$2; process.stdout.write(String(v!=null?v:'')); }
      catch(e){ process.stdout.write(''); }
    });
  " 2>/dev/null
}

print_header() {
  echo ""
  echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo -e "${CYAN}  $1${NC}"
  echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
}

run_test() {
  local test_name="$1"
  local expected_status="$2"
  local actual_status="$3"
  local response_body="$4"
  TOTAL=$((TOTAL + 1))
  if [ "$actual_status" == "$expected_status" ]; then
    echo -e "  ${GREEN}✅ PASS${NC} — $test_name (HTTP $actual_status)"
    PASS=$((PASS + 1))
  else
    echo -e "  ${RED}❌ FAIL${NC} — $test_name (expected $expected_status, got $actual_status)"
    echo -e "  ${YELLOW}Response: $(echo "$response_body" | head -c 200)${NC}"
    FAIL=$((FAIL + 1))
  fi
}

# 1. HEALTH CHECK
print_header "1. Health Check"
RESPONSE=$(curl -s -w "\n%{http_code}" "$BASE/api/auth/login" -X POST -H "Content-Type: application/json" -d '{"email":"","password":""}' 2>/dev/null || echo -e "\n000")
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
TOTAL=$((TOTAL + 1))
if [ "$STATUS" != "000" ]; then
  echo -e "  ${GREEN}✅ PASS${NC} — Server is reachable (HTTP $STATUS)"
  PASS=$((PASS + 1))
else
  echo -e "  ${RED}❌ FAIL${NC} — Server not reachable"
  FAIL=$((FAIL + 1))
fi

# 2. REGISTER PARTICIPANT
print_header "2. Auth: Register Participant"
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/auth/register" \
  -H "Content-Type: application/json" \
  -d "{\"firstName\":\"Smoke\",\"lastName\":\"Participant\",\"email\":\"$PART_EMAIL\",\"password\":\"$PART_PASSWORD\"}")
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "POST /api/auth/register (participant)" "201" "$STATUS" "$BODY"
PARTICIPANT_TOKEN=$(json_get "$BODY" "o.token")
echo -e "  ${YELLOW}Participant Token: ${PARTICIPANT_TOKEN:0:30}...${NC}"

# 3. LOGIN ADMIN
print_header "3. Auth: Login (Admin)"
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/auth/login" \
  -H "Content-Type: application/json" \
  -d "$(SMOKE_ADMIN_EMAIL="$SMOKE_ADMIN_EMAIL" SMOKE_ADMIN_PASSWORD="$SMOKE_ADMIN_PASSWORD" node -e 'process.stdout.write(JSON.stringify({email:process.env.SMOKE_ADMIN_EMAIL,password:process.env.SMOKE_ADMIN_PASSWORD}))')")
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "POST /api/auth/login (admin)" "200" "$STATUS" "$BODY"
ADMIN_TOKEN=$(json_get "$BODY" "o.token")
echo -e "  ${YELLOW}Admin Token: ${ADMIN_TOKEN:0:30}...${NC}"

ADMIN_ROLE=$(json_get "$BODY" "o.data.role")
TOTAL=$((TOTAL + 1))
if [ "$ADMIN_ROLE" == "admin" ]; then
  echo -e "  ${GREEN}✅ PASS${NC} — Login returns role = admin"
  PASS=$((PASS + 1))
else
  echo -e "  ${RED}❌ FAIL${NC} — Expected role=admin, got '$ADMIN_ROLE'"
  FAIL=$((FAIL + 1))
fi

# 4. LOGIN PARTICIPANT
print_header "4. Auth: Login (Participant)"
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$PART_EMAIL\",\"password\":\"$PART_PASSWORD\"}")
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "POST /api/auth/login (participant)" "200" "$STATUS" "$BODY"

PART_ROLE=$(json_get "$BODY" "o.data.role")
TOTAL=$((TOTAL + 1))
if [ "$PART_ROLE" == "participant" ]; then
  echo -e "  ${GREEN}✅ PASS${NC} — Login returns role = participant"
  PASS=$((PASS + 1))
else
  echo -e "  ${RED}❌ FAIL${NC} — Expected role=participant, got '$PART_ROLE'"
  FAIL=$((FAIL + 1))
fi

# 5. AUTH: GET ME
print_header "5. Auth: Get Me (Profile)"
RESPONSE=$(curl -s -w "\n%{http_code}" "$BASE/api/auth/me" \
  -H "Authorization: Bearer $PARTICIPANT_TOKEN")
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "GET /api/auth/me (participant)" "200" "$STATUS" "$BODY"

ME_EMAIL=$(json_get "$BODY" "o.data.email")
TOTAL=$((TOTAL + 1))
if [ "$ME_EMAIL" == "$PART_EMAIL" ]; then
  echo -e "  ${GREEN}✅ PASS${NC} — /me returns correct email"
  PASS=$((PASS + 1))
else
  echo -e "  ${RED}❌ FAIL${NC} — Expected email=$PART_EMAIL, got '$ME_EMAIL'"
  FAIL=$((FAIL + 1))
fi

# 6. ADMIN: CREATE ORGANIZER (auto-generated)
print_header "6. Admin: Create Organizer (auto-generated)"
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/admin/organizers" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -d "{\"name\":\"$ORG_AUTO_NAME\",\"category\":\"Smoke Test\",\"description\":\"Created by testAPIs.sh run $RUN_ID\"}")
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "POST /api/admin/organizers (create auto-generated)" "201" "$STATUS" "$BODY"
ORG_ID=$(json_get "$BODY" "o.data._id")
ORG_AUTO_EMAIL=$(json_get "$BODY" "o.data.email")
echo -e "  ${YELLOW}Organizer ID: $ORG_ID${NC}"

# 7. ADMIN: CREATE ORGANIZER (manual)
print_header "7. Admin: Create Organizer (manual)"
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/admin/create-organizer" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -d "{\"name\":\"Smoke Manual $RUN_ID\",\"email\":\"$ORG_MANUAL_EMAIL\",\"password\":\"$ORG_MANUAL_PASSWORD\",\"category\":\"Smoke Test\",\"description\":\"Created by testAPIs.sh\"}")
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "POST /api/admin/create-organizer (manual)" "201" "$STATUS" "$BODY"

# 8. LOGIN ORGANIZER
print_header "8. Auth: Login (Organizer - manual)"
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$ORG_MANUAL_EMAIL\",\"password\":\"$ORG_MANUAL_PASSWORD\"}")
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "POST /api/auth/login (organizer)" "200" "$STATUS" "$BODY"

ORG_ROLE=$(json_get "$BODY" "o.data.role")
TOTAL=$((TOTAL + 1))
if [ "$ORG_ROLE" == "organizer" ]; then
  echo -e "  ${GREEN}✅ PASS${NC} — Login returns role = organizer"
  PASS=$((PASS + 1))
else
  echo -e "  ${RED}❌ FAIL${NC} — Expected role=organizer, got '$ORG_ROLE'"
  FAIL=$((FAIL + 1))
fi

# 9. ADMIN: LIST ORGANIZERS
print_header "9. Admin: List Organizers"
RESPONSE=$(curl -s -w "\n%{http_code}" "$BASE/api/admin/organizers" \
  -H "Authorization: Bearer $ADMIN_TOKEN")
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "GET /api/admin/organizers" "200" "$STATUS" "$BODY"
ORG_COUNT=$(json_get "$BODY" "o.data.length")
echo -e "  ${YELLOW}Organizers found: $ORG_COUNT${NC}"

# 10. USERS: GET ALL ORGANIZERS
print_header "10. Users: Get All Organizers"
RESPONSE=$(curl -s -w "\n%{http_code}" "$BASE/api/users/organizers" \
  -H "Authorization: Bearer $PARTICIPANT_TOKEN")
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "GET /api/users/organizers" "200" "$STATUS" "$BODY"

# 11. USERS: UPDATE PREFERENCES
print_header "11. Users: Update Preferences"
RESPONSE=$(curl -s -w "\n%{http_code}" -X PUT "$BASE/api/users/preferences" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $PARTICIPANT_TOKEN" \
  -d "{\"interests\":[\"tech\",\"music\"],\"followedOrganizers\":[\"$ORG_ID\"]}")
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "PUT /api/users/preferences" "200" "$STATUS" "$BODY"

# 12. EDGE CASE: Non-IIIT email
print_header "12. Edge Case: Non-IIIT email"
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/auth/register" \
  -H "Content-Type: application/json" \
  -d "{\"firstName\":\"Outsider\",\"lastName\":\"User\",\"email\":\"smoke${RUN_ID}@example.com\",\"password\":\"$PART_PASSWORD\"}")
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "POST /api/auth/register (non-IIIT email → reject)" "400" "$STATUS" "$BODY"

# 13. EDGE CASE: Duplicate email
print_header "13. Edge Case: Duplicate registration"
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/auth/register" \
  -H "Content-Type: application/json" \
  -d "{\"firstName\":\"Smoke\",\"lastName\":\"Participant\",\"email\":\"$PART_EMAIL\",\"password\":\"$PART_PASSWORD\"}")
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "POST /api/auth/register (duplicate → reject)" "400" "$STATUS" "$BODY"

# 14. EDGE CASE: No token → 401
print_header "14. Edge Case: No token → 401"
RESPONSE=$(curl -s -w "\n%{http_code}" "$BASE/api/admin/organizers")
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "GET /api/admin/organizers (no token)" "401" "$STATUS" "$BODY"

# 15. EDGE CASE: Participant → admin route → 403
print_header "15. Edge Case: Participant → admin route → 403"
RESPONSE=$(curl -s -w "\n%{http_code}" "$BASE/api/admin/organizers" \
  -H "Authorization: Bearer $PARTICIPANT_TOKEN")
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "GET /api/admin/organizers (participant token → 403)" "403" "$STATUS" "$BODY"

# CLEANUP
print_header "CLEANUP: Removing test data from DB"
(
  cd "$(dirname "$0")/.." &&
  SMOKE_MONGO_URI="$SMOKE_MONGO_URI" PART_EMAIL="$PART_EMAIL" \
  ORG_EMAILS="$ORG_MANUAL_EMAIL,$ORG_AUTO_EMAIL" ORG_ID="$ORG_ID" RUN_ID="$RUN_ID" node -e '
const mongoose = require("mongoose");
const Participant = require("./models/Participant");
const Organizer = require("./models/Organizer");
(async () => {
  // Connects only to the explicitly configured disposable database and deletes only the records of this run
  await mongoose.connect(process.env.SMOKE_MONGO_URI);
  const orgEmails = process.env.ORG_EMAILS.split(",").filter((e) => e && e.includes(process.env.RUN_ID));
  const r1 = await Participant.deleteOne({ email: process.env.PART_EMAIL });
  const r2 = await Organizer.deleteMany({ email: { $in: orgEmails } });
  console.log("  Deleted smoke-test participants:", r1.deletedCount);
  console.log("  Deleted smoke-test organizers:", r2.deletedCount);
  await mongoose.connection.close();
})().catch((e) => { console.error("  Cleanup failed:", e.message); process.exit(1); });
'
)

# SUMMARY
echo ""
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${CYAN}  TEST SUMMARY${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "  Total: $TOTAL"
echo -e "  ${GREEN}Passed: $PASS${NC}"
echo -e "  ${RED}Failed: $FAIL${NC}"
echo ""
if [ $FAIL -eq 0 ]; then
  echo -e "  ${GREEN}🎉 ALL TESTS PASSED!${NC}"
else
  echo -e "  ${RED}⚠️  SOME TESTS FAILED — check output above${NC}"
fi
echo ""
