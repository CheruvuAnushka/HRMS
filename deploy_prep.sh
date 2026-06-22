#!/bin/bash
set -e

echo "Cleaning up old folders..."
rm -rf ~/backend ~/frontend ~/HRMS-Cityscene

echo "Cloning repository..."
git clone https://github.com/Citysceneglobal-codebase/HRMS-Cityscene.git ~/HRMS-Cityscene
cd ~/HRMS-Cityscene
git checkout arushi-dev

echo "Setting up backend .env..."
cat << 'EOF' > ~/HRMS-Cityscene/backend/.env
PORT=4000
NODE_ENV=production
DATABASE_URL="postgresql://hrms_user:hrms_secure_pass_2026@localhost:5432/cityscene_hrms?schema=public"
JWT_ACCESS_SECRET="generate_a_very_long_secure_random_string_here_access"
JWT_REFRESH_SECRET="generate_a_very_long_secure_random_string_here_refresh"
ENCRYPTION_KEY="0123456789abcdef0123456789abcdef"
JWT_ACCESS_EXPIRY="7d"
JWT_REFRESH_EXPIRY="15d"
CORS_ORIGIN="http://44.197.40.175,https://hrmsdemo.citysceneglobal.com,http://localhost:5173,http://localhost:3000,http://127.0.0.1:3000"
EOF

echo "Checking dependencies..."
if ! command -v node &> /dev/null; then
    echo "Installing Node.js..."
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
    sudo apt-get install -y nodejs
fi

if ! command -v pm2 &> /dev/null; then
    echo "Installing PM2..."
    sudo npm install -g pm2
fi

if ! command -v psql &> /dev/null; then
    echo "Installing PostgreSQL..."
    sudo apt-get update
    sudo apt-get install -y postgresql postgresql-contrib
fi

echo "Prep complete!"
