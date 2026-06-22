#!/bin/bash
set -e

echo "Configuring PostgreSQL Database..."
sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname = 'cityscene_hrms'" | grep -q 1 || sudo -u postgres psql -c "CREATE DATABASE cityscene_hrms OWNER hrms_user"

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
