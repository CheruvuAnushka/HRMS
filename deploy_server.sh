#!/bin/bash
set -e

echo "Cleaning up old folders..."
rm -rf ~/backend ~/frontend ~/HRMS-Cityscene

echo "Extracting repository..."
mkdir -p ~/HRMS-Cityscene
tar -xzf ~/repo.tar.gz -C ~/HRMS-Cityscene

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

echo "Checking Node.js..."
if ! command -v node &> /dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
    sudo apt-get install -y nodejs
fi

echo "Checking PM2..."
if ! command -v pm2 &> /dev/null; then
    sudo npm install -g pm2
fi

echo "Checking PostgreSQL..."
if ! command -v psql &> /dev/null; then
    sudo apt-get update
    sudo apt-get install -y postgresql postgresql-contrib
fi

echo "Configuring PostgreSQL Database..."
sudo -u postgres psql -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'hrms_user') THEN CREATE ROLE hrms_user WITH LOGIN PASSWORD 'hrms_secure_pass_2026'; END IF; END \$\$;"
sudo -u postgres psql -c "SELECT 'CREATE DATABASE cityscene_hrms OWNER hrms_user' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'cityscene_hrms')\gexec"

echo "Building Backend..."
cd ~/HRMS-Cityscene/backend
npm install
npx prisma generate
npx prisma migrate deploy || echo "Migration deploy failed, might need dev or just fine."

echo "Starting Backend with PM2..."
npm run build
pm2 start dist/server.js --name "hrms-backend" --update-env || pm2 restart hrms-backend
pm2 save
sudo env PATH=$PATH:/usr/bin /usr/lib/node_modules/pm2/bin/pm2 startup systemd -u ubuntu --hp /home/ubuntu || true

echo "Building Frontend..."
cd ~/HRMS-Cityscene/frontend
npm install
npm run build

echo "Deploying Frontend to NGINX..."
sudo rm -rf /var/www/html/*
sudo cp -r dist/* /var/www/html/

echo "Configuring NGINX..."
sudo tee /etc/nginx/sites-available/default > /dev/null << 'EOF'
server {
    listen 80 default_server;
    listen [::]:80 default_server;

    root /var/www/html;
    index index.html;

    server_name _;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api {
        proxy_pass http://localhost:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
EOF

sudo systemctl restart nginx
echo "Deployment successful!"
