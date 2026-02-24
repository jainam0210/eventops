#!/bin/bash
# =============================================================================
# API Test Script — Felicity Event Management System
# Usage: chmod +x scripts/testAPIs.sh && ./scripts/testAPIs.sh
# =============================================================================

BASE="http://localhost:5000"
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
  -d '{"firstName":"Test","lastName":"Student","email":"teststudent@students.iiit.ac.in","password":"Test@12345"}')
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "POST /api/auth/register (participant)" "201" "$STATUS" "$BODY"
PARTICIPANT_TOKEN=$(json_get "$BODY" "o.token")
echo -e "  ${YELLOW}Participant Token: ${PARTICIPANT_TOKEN:0:30}...${NC}"

# 3. LOGIN ADMIN
print_header "3. Auth: Login (Admin)"
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@felicity.iiit.ac.in","password":"adminpassword"}')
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
  -d '{"email":"teststudent@students.iiit.ac.in","password":"Test@12345"}')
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
if [ "$ME_EMAIL" == "teststudent@students.iiit.ac.in" ]; then
  echo -e "  ${GREEN}✅ PASS${NC} — /me returns correct email"
  PASS=$((PASS + 1))
else
  echo -e "  ${RED}❌ FAIL${NC} — Expected email=teststudent@students.iiit.ac.in, got '$ME_EMAIL'"
  FAIL=$((FAIL + 1))
fi

# 6. ADMIN: CREATE ORGANIZER (auto-generated)
print_header "6. Admin: Create Organizer (auto-generated)"
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/admin/organizers" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -d '{"name":"E-Cell","category":"Entrepreneurship","description":"Entrepreneurship cell of IIIT Hyderabad"}')
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "POST /api/admin/organizers (create E-Cell)" "201" "$STATUS" "$BODY"
ORG_ID=$(json_get "$BODY" "o.data._id")
echo -e "  ${YELLOW}Organizer ID: $ORG_ID${NC}"

# 7. ADMIN: CREATE ORGANIZER (manual)
print_header "7. Admin: Create Organizer (manual)"
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/admin/create-organizer" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -d '{"name":"E-Maestros","email":"emaestros@iiit.ac.in","password":"Emaestros@123","category":"Cultural","description":"Cultural committee"}')
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "POST /api/admin/create-organizer (manual)" "201" "$STATUS" "$BODY"

# 8. LOGIN ORGANIZER
print_header "8. Auth: Login (Organizer - E-Maestros)"
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"emaestros@iiit.ac.in","password":"Emaestros@123"}')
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
  -d '{"firstName":"Outsider","lastName":"User","email":"outsider@gmail.com","password":"Test@12345"}')
BODY=$(echo "$RESPONSE" | sed '$d')
STATUS=$(echo "$RESPONSE" | tail -n 1)
run_test "POST /api/auth/register (non-IIIT email → reject)" "400" "$STATUS" "$BODY"

# 13. EDGE CASE: Duplicate email
print_header "13. Edge Case: Duplicate registration"
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/auth/register" \
  -H "Content-Type: application/json" \
  -d '{"firstName":"Test","lastName":"Student","email":"teststudent@students.iiit.ac.in","password":"Test@12345"}')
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
node -e "
const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const Participant = require('./models/Participant');
const Organizer = require('./models/Organizer');
(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const r1 = await Participant.deleteOne({ email: 'teststudent@students.iiit.ac.in' });
  const r2 = await Organizer.deleteOne({ email: 'emaestros@iiit.ac.in' });
  const r3 = await Organizer.deleteOne({ firstName: 'E-Cell' });
  console.log('  Deleted test participant:', r1.deletedCount);
  console.log('  Deleted test organizer (E-Maestros):', r2.deletedCount);
  console.log('  Deleted test organizer (E-Cell):', r3.deletedCount);
  await mongoose.connection.close();
})();
"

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
