#!/bin/bash
set -e

echo "Starting Backend with PM2..."
cd ~/HRMS-Cityscene/backend
pm2 start dist/app.js --name "hrms-backend" --update-env || pm2 restart hrms-backend
pm2 save

echo "Building Frontend..."
cd ~/HRMS-Cityscene/frontend
npm install
npm run build

echo "Deploying Frontend to NGINX..."
sudo rm -rf /var/www/html/*
sudo cp -r dist/* /var/www/html/

echo "Restarting NGINX..."
sudo systemctl restart nginx
echo "Deployment successful!"
