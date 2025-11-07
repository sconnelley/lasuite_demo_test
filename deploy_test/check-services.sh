#!/bin/bash

echo "======================================"
echo "Railway Services Diagnostic Check"
echo "======================================"
echo ""

echo "1. Checking service status..."
railway status
echo ""

echo "2. Checking frontend service logs (last 20 lines)..."
echo "--------------------------------------"
railway logs --service frontend --tail 20
echo ""

echo "3. Checking gateway service logs (last 20 lines)..."
echo "--------------------------------------"
railway logs --service gateway --tail 20
echo ""

echo "4. Testing gateway health endpoint..."
echo "--------------------------------------"
curl -v https://gateway-production-0504.up.railway.app/health
echo ""
echo ""

echo "5. Testing frontend through gateway..."
echo "--------------------------------------"
curl -I https://gateway-production-0504.up.railway.app/
echo ""

echo "======================================"
echo "Diagnostic Check Complete"
echo "======================================"
echo ""
echo "Common issues:"
echo "- If frontend logs show errors: Fix frontend service"
echo "- If gateway logs show 'no resolver': DNS issue (should be fixed now)"
echo "- If gateway logs show 'connection refused': Frontend not listening on 3000"
echo "- If gateway logs show 'could not be resolved': Service name mismatch"
echo ""
echo "Next steps:"
echo "1. Check if frontend service name in Railway matches 'frontend'"
echo "2. Ensure frontend is listening on 0.0.0.0:3000"
echo "3. Redeploy gateway: cd gateway && railway up"

