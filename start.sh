#!/bin/bash

# ============================================
# PULSE - Quick Start Script
# ============================================
# Starts the server and checks everything
# ============================================

echo "
╔═══════════════════════════════════════════╗
║     PULSE Quick Start Script             ║
╚═══════════════════════════════════════════╝
"

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed!"
    echo "   Install from: https://nodejs.org"
    exit 1
fi

echo "✓ Node.js found: $(node --version)"

# Check if npm is installed
if ! command -v npm &> /dev/null; then
    echo "❌ npm is not installed!"
    exit 1
fi

echo "✓ npm found: $(npm --version)"

# Check if package.json exists
if [ ! -f "package-configured.json" ]; then
    echo "❌ package-configured.json not found!"
    echo "   Are you in the right directory?"
    exit 1
fi

echo "✓ package-configured.json found"

# Install dependencies if node_modules doesn't exist
if [ ! -d "node_modules" ]; then
    echo ""
    echo "📦 Installing dependencies..."
    npm install
    
    if [ $? -ne 0 ]; then
        echo "❌ Failed to install dependencies!"
        exit 1
    fi
    
    echo "✓ Dependencies installed"
else
    echo "✓ Dependencies already installed"
fi

# Check if server file exists
if [ ! -f "server-configured.js" ]; then
    echo "❌ server-configured.js not found!"
    exit 1
fi

echo "✓ Server file found"

# Check if port 3000 is available
if lsof -Pi :3000 -sTCP:LISTEN -t >/dev/null 2>&1; then
    echo ""
    echo "⚠️  Port 3000 is already in use!"
    echo "   Killing existing process..."
    lsof -ti:3000 | xargs kill -9
    sleep 1
fi

echo "✓ Port 3000 is available"

echo ""
echo "╔═══════════════════════════════════════════╗
║     Starting PULSE Server...             ║
╚═══════════════════════════════════════════╝"
echo ""

# Start the server
npm start
