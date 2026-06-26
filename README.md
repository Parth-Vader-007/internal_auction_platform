# Auction Platform

## Project Overview

This project is a full-stack auction platform where users can participate in live auctions, place bids, and manage their items and wishlists. The system supports real-time bidding, user authentication, admin management, notifications, and more.

## Features

- User registration, login, and authentication
- Live auctions with real-time bidding
- Admin panel for auction/item management
- Notifications for bids, wins, and outbids
- Wishlist and item management
- Chat and direct messaging during auctions

## Framework & Tools

**Backend:**
- Node.js
- Express.js
- MongoDB (Mongoose)
- JWT (jsonwebtoken)
- bcryptjs
- Nodemailer

**Frontend:**
- Angular
- RxJS
- TypeScript

**Development & Tools:**
- npm
- nodemon
- Docker (optional, for deployment)

## Getting Started

### Prerequisites

- Node.js (v16+)
- npm
- MongoDB

### Installation

1. **Clone the repository:**
	```
	git clone https://github.com/ShaimaaAliECE/group-project-team-03
	cd group-project-team-03
	```

2. **Backend setup:**
	```
	cd backend
	npm install
	npm run dev
	```

3. **Frontend setup:**
	```
	cd frontend
	npm install
	npm start
	```

4. **Environment variables:**
	- Configure `.env` in the backend for MongoDB URI and other secrets.

## User Manual

### For Users

- **Register/Login:** Create an account or log in to participate in auctions.
- **Browse Auctions:** View live, scheduled, and closed auctions.
- **Place Bids:** Place bids on items during live auctions. You must place at least one bid in the first 30 minutes to continue bidding after that.
- **Wishlist:** Add items to your wishlist for quick access.
- **Notifications:** Receive notifications for outbids, wins, and auction updates.

### For Admins

- **Login:** Access the admin panel with admin credentials.
- **Manage Auctions/Items:** Create, edit, or close auctions and items.
- **View Reports:** Access auction reports and user activity.
- **Send Notifications:** Notify users about important events.

## Project Structure

- `backend/` - Node.js/Express API, MongoDB models, routes, and utilities
- `frontend/` - Angular application (UI, components, services)
- `README.md` - Project documentation

## Scripts

- **Backend:**  
  - `npm run dev` - Start backend with nodemon
  - `npm start` - Start backend
- **Frontend:**  
  - `npm start` - Start Angular dev server

## Team Members

- Aaron Siby
- Etan Feidelberg
- Khilan Desai
- Parth Valand
- Shehbaaz Virk
