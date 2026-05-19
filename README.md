# BioPhyto Analytics Platform

A comprehensive analytics platform for phytotoxicity testing and batch management with FastAPI backend and React frontend.

## Project Structure

```
biophyto/
├── backend/                 # FastAPI backend
│   ├── main.py             # Main FastAPI application
│   ├── database.py         # Database configuration
│   ├── models.py           # SQLAlchemy models
│   ├── schemas.py          # Pydantic schemas
│   ├── auth.py             # Authentication utilities
│   ├── seed.py             # Database seeding
│   ├── routers/            # API route handlers
│   │   ├── auth.py
│   │   ├── batches.py
│   │   └── analysis.py
│   └── services/           # Business logic services
│       ├── certificate.py
│       ├── compliance.py
│       ├── excel_parser.py
│       ├── phytotoxicity.py
│       └── statistics.py
├── frontend/                # React frontend (Vite)
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   └── contexts/
│   ├── package.json
│   └── vite.config.js
├── venv/                    # Python virtual environment
└── requirements.txt
```

## Prerequisites

- Python 3.11+
- Node.js 16+
- Git

## Setup Instructions

### 1. Clone and Navigate to Project Directory

```bash
cd c:\Biopytho
```

### 2. Backend Setup

#### Create and Activate Virtual Environment

```powershell
# Create virtual environment
python -m venv venv

# Activate virtual environment
& venv\Scripts\Activate.ps1
```

#### Install Python Dependencies

```powershell
# Install requirements
pip install -r backend/requirements.txt
```

#### Database Setup

The application uses SQLite by default. The database will be created automatically when the server starts.

#### Seed Database with Admin User

```powershell
# Navigate to backend directory
cd backend

# Activate virtual environment
& ..\venv\Scripts\Activate.ps1

# Run seed script to create admin user
python seed.py
```

Seeded credentials:
- **Username**: `admin@biophyto.test`
- **Password**: `password123`

#### Start Backend Server

```powershell
# From backend directory (venv already activated)
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

The backend API will be available at: `http://127.0.0.1:8000`

API Documentation (Swagger UI): `http://127.0.0.1:8000/docs`

### 3. Frontend Setup

Open a new terminal window and navigate to the frontend directory:

```powershell
# Navigate to frontend directory
cd frontend

# Install Node.js dependencies
npm install

# Start the development server
npm run dev
```

The frontend will be available at: `http://localhost:5173`

### 4. Login to the Application

- **Frontend**: http://localhost:5173
- **Backend API**: http://127.0.0.1:8000
- **API Documentation**: http://127.0.0.1:8000/docs

**Default Credentials**:
- **Username**: `admin@biophyto.test`
- **Password**: `password123`

## Core Features

### Batch Management
- **Create & View Batches**: Organize phytotoxicity trials by batch
- **Edit Batch Metadata**: Update batch details as needed
- **Delete Batch**: Remove entire batch with all associated data (trials, chemical analysis, reports)

### Trial Data Management
- **Add Single Trial**: Manually enter individual trial measurements
- **Edit Trial Data**: Correct any data entry errors without re-entering everything
- **Delete Trial**: Remove individual trial records
- **Bulk Import**: Import multiple trials from Excel files with flexible column naming
  - Supports various column name formats (e.g., "Day", "day_number", "Treatment", "treatment_ratio")
  - See [EXCEL_IMPORT_GUIDE.md](./EXCEL_IMPORT_GUIDE.md) for detailed format requirements

### Analysis & Reports
- **Germination Index (GI) Calculation**: Automatic GI and inhibition percentage calculation with R² confidence score
- **PDF Certificates**: Generate compliance certificates with test results
- **Chemical Analysis**: Track pH, EC, C:N ratio, and contamination metrics
- **Compliance Status**: Automatic verdict generation (SAFE/TOXIC/UNCERTAIN)

### Data Integrity
- **Duplicate Prevention**: Excel import automatically handles missing/malformed data
- **Error Reporting**: Clear error messages identifying exactly what went wrong
- **Confirmation Dialogs**: Prevent accidental data deletion with confirmation prompts
- **Transaction Safety**: All database operations are atomic and rolled back on failure

## Development Workflow

### Running Both Services Simultaneously

1. **Terminal 1 - Backend**:
   ```powershell
   cd c:\Biopytho\backend
   & ..\.venv\Scripts\Activate.ps1
   python seed.py                    # Create admin user
   uvicorn main:app --host 127.0.0.1 --port 8000 --reload
   ```

2. **Terminal 2 - Frontend**:
   ```powershell
   cd c:\Biopytho\frontend
   npm run dev
   ```

### Database Management

#### View Database
```powershell
# The SQLite database file is located at: backend/biophyto.db
# You can view it using any SQLite browser or command line
```

#### Reset Database
```powershell
cd backend
& ..\venv\Scripts\Activate.ps1
python seed.py  # If you have a seed script
```

## Available Scripts

### Backend
- `uvicorn main:app --reload` - Start development server
- `uvicorn main:app` - Start production server

### Frontend
- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build

## API Endpoints

- `GET /api/hello` - Health check
- `POST /api/auth/login` - User authentication
- `GET /api/batches` - List batches
- `POST /api/batches` - Create new batch
- `GET /api/analysis` - Analysis endpoints

## Troubleshooting

### Common Issues

1. **Authentication Failed**
   - Ensure you ran `python seed.py` first
   - Clear browser localStorage: `localStorage.removeItem('biophyto_token')`
   - Verify backend is running and seeded admin user exists
   - Check browser DevTools Network tab to confirm `/api/auth/login` returns 200 status

2. **Module Import Errors**
   - Ensure you're in the correct directory
   - Virtual environment is activated
   - All dependencies are installed

3. **Port Already in Use**
   ```powershell
   # Kill process using port 8000
   Get-Process -Name uvicorn -ErrorAction SilentlyContinue | Stop-Process -Force
   ```

4. **Cannot Reach Backend (ERR_ADDRESS_INVALID)**
   - Do NOT use `0.0.0.0` in browser address bar
   - Use `http://127.0.0.1:8000` or `http://localhost:8000` instead
   - Ensure backend is running

5. **Database Connection Issues**
   - Check if `biophyto.db` exists in backend folder
   - Ensure proper permissions
   - Run `python seed.py` to initialize database

6. **Frontend Build Issues**
   ```powershell
   cd frontend
   rm -rf node_modules package-lock.json
   npm install
   ```

### Environment Variables

Create a `.env` file in the backend directory for configuration:

```env
DATABASE_URL=sqlite:///./biophyto.db
SECRET_KEY=your-secret-key-here
```

## API Endpoints Summary

| Method | Path | Role | Purpose |
|--------|------|------|---------|
| POST | `/api/auth/login` | Any | User authentication |
| POST | `/api/auth/register` | Any | Create new account |
| GET | `/api/batches` | Any | List all batches |
| POST | `/api/batches` | ADMIN | Create batch |
| DELETE | `/api/batches/{id}` | ADMIN | Delete batch & all data |
| POST | `/api/batches/{id}/upload-excel` | ADMIN | Bulk import trials |
| POST | `/api/batches/chemical` | ADMIN | Add chemical analysis |
| POST | `/api/batches/trials` | Any | Add single trial |
| PUT | `/api/batches/trials/{id}` | Any | Edit trial data |
| DELETE | `/api/batches/trials/{id}` | Any | Delete trial |
| POST | `/api/analysis/{id}/calculate-gi` | Any | Calculate GI & R² |
| GET | `/api/analysis/{id}/certificate` | Any | Download PDF cert |
| GET | `/api/analysis/reports` | Any | List all reports |

## Contributing

1. Create a feature branch
2. Make your changes
3. Test both frontend and backend
4. Submit a pull request

## License

This project is licensed under the MIT License.