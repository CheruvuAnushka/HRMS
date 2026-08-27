import { useState, useEffect, useRef } from 'react';
import { Camera, MapPin, Clock, LogOut, CheckCircle, RefreshCcw } from 'lucide-react';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';

function getDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3; // metres
  const p1 = lat1 * Math.PI / 180;
  const p2 = lat2 * Math.PI / 180;
  const dp = (lat2 - lat1) * Math.PI / 180;
  const dl = (lon2 - lon1) * Math.PI / 180;

  const a = Math.sin(dp/2) * Math.sin(dp/2) +
            Math.cos(p1) * Math.cos(p2) *
            Math.sin(dl/2) * Math.sin(dl/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

  return R * c;
}

export default function CheckInWidget() {
  const user = useAuthStore((s) => s.user);
  const [isCheckedIn, setIsCheckedIn] = useState(false);
  const [timerSec, setTimerSec] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionActive, setSessionActive] = useState(false);

  // New states for camera preview flow
  const [cameraActive, setCameraActive] = useState(false);
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [actionType, setActionType] = useState<'check-in' | 'check-out' | null>(null);
  const [remarks, setRemarks] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Fetch initial state
  useEffect(() => {
    fetchAttendanceState();
    
    // Cleanup Object URLs on unmount
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
      stopCameraTracks();
    };
  }, [photoPreviewUrl]);

  // Timer effect
  useEffect(() => {
    let interval: any;
    if (sessionActive && !cameraActive && !photoPreviewUrl) {
      interval = setInterval(() => {
        setTimerSec((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [sessionActive, cameraActive, photoPreviewUrl]);

  const fetchAttendanceState = async () => {
    try {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date();
      endOfDay.setHours(23, 59, 59, 999);
      const res = await api.get(`/attendance/my-attendance`, {
        params: { startDate: startOfDay.toISOString(), endDate: endOfDay.toISOString() }
      });
      const todayRecord = res.data.data?.[0];
      
      if (todayRecord) {
        if (todayRecord.checkInTime && !todayRecord.checkOutTime) {
           setIsCheckedIn(true);
           setSessionActive(true);
           
           // Calculate elapsed seconds today since the active session's checkin + accumulated
           let activeCheckInTime = new Date(todayRecord.checkInTime).getTime();
           if (todayRecord.sessions && todayRecord.sessions.length > 0) {
             const activeSession = todayRecord.sessions.find((s: any) => !s.checkOutTime);
             if (activeSession && activeSession.checkInTime) {
               activeCheckInTime = new Date(activeSession.checkInTime).getTime();
             }
           }
           const now = new Date().getTime();
           const currentSessionSec = Math.floor((now - activeCheckInTime) / 1000);
           setTimerSec((todayRecord.totalTimerSec || 0) + currentSessionSec);
        } else if (todayRecord.checkOutTime) {
           // Checked out, but multiple checkins might be allowed. Show current accumlated time.
           setIsCheckedIn(false);
           setSessionActive(false);
           setTimerSec(todayRecord.totalTimerSec || 0);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const stopCameraTracks = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((trk) => trk.stop());
      videoRef.current.srcObject = null;
    }
  };

  const startCamera = async (type: 'check-in' | 'check-out') => {
    setError(null);
    setActionType(type);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access requires HTTPS or localhost context.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
      setCameraActive(true);
      setPhotoBlob(null);
      if (photoPreviewUrl) {
         URL.revokeObjectURL(photoPreviewUrl);
         setPhotoPreviewUrl(null);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to access camera');
      setActionType(null);
      setCameraActive(false);
    }
  };

  const capturePhoto = () => {
    setError(null);
    if (!videoRef.current || !canvasRef.current) {
      setError('UI elements for camera not found');
      return;
    }
       
    if (videoRef.current.videoWidth === 0) {
      setError('Camera stream not active');
      return;
    }

    const context = canvasRef.current.getContext('2d');
    if (context) {
      canvasRef.current.width = videoRef.current.videoWidth;
      canvasRef.current.height = videoRef.current.videoHeight;
      context.drawImage(videoRef.current, 0, 0);
      canvasRef.current.toBlob((blob) => {
        if (blob) {
           setPhotoBlob(blob);
           setPhotoPreviewUrl(URL.createObjectURL(blob));
           setCameraActive(false);
           stopCameraTracks();
        } else {
           setError('Failed to encode image from camera');
        }
      }, 'image/jpeg', 0.8);
    } else {
      setError('Canvas context not available');
    }
  };

  const retakePhoto = async () => {
    if (actionType) {
      await startCamera(actionType);
    }
  };

  const cancelAction = () => {
    stopCameraTracks();
    setCameraActive(false);
    setActionType(null);
    setPhotoBlob(null);
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoPreviewUrl(null);
    setRemarks('');
    setError(null);
  };

  const getLocation = (): Promise<GeolocationPosition> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject('Geolocation not supported');
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        timeout: 5000,
        enableHighAccuracy: true,
        maximumAge: 0
      });
    });
  };

  const submitAction = async () => {
    if (!actionType || !photoBlob) return;
    if (!remarks.trim()) {
      setError('Remarks are required.');
      return;
    }
    
    setLoading(true);
    setError(null);
    try {
       let position: GeolocationPosition | null = null;
       try {
         position = await getLocation();
       } catch (geoErr) {
         console.warn('Geolocation unavailable:', geoErr);
       }

       if (!position && user?.employee && !user.employee.allowRemoteCheckIn) {
         setError('Location access is required for office check-in. Please enable location or request remote check-in access.');
         setLoading(false);
         return;
       }

       // Geofence check: only enforce if we HAVE a position AND the employee
       // is NOT remote AND the office has geofence coordinates configured.
       if (position && user?.employee) {
          if (!user.employee.allowRemoteCheckIn && (user.employee.office?.locations?.length || 0) > 0) {
            let isWithinAnyLocation = false;
            let closestDistance = Infinity;

            for (const loc of user.employee.office?.locations || []) {
              const distance = getDistance(
                position.coords.latitude,
                position.coords.longitude,
                loc.latitude,
                loc.longitude
              );
              const radius = loc.geofenceRadius || 500;
              
              if (distance <= radius) {
                isWithinAnyLocation = true;
                break;
              }
              if (distance - radius < closestDistance) {
                closestDistance = distance - radius;
              }
            }

            if (!isWithinAnyLocation) {
              setError(`You are ${Math.round(closestDistance)}m outside the closest permitted office zone.`);
              setLoading(false);
              return;
            }
          }
       }

       const formData = new FormData();
       formData.append('selfie', photoBlob, 'selfie.jpg');
       formData.append('remarks', remarks.trim());
       if (position) {
          formData.append('latitude', position.coords.latitude.toString());
          formData.append('longitude', position.coords.longitude.toString());
       }

       await api.post(`/attendance/${actionType}`, formData, {
         headers: { 'Content-Type': 'multipart/form-data' }
       });

       cancelAction();
       await fetchAttendanceState(); // refresh state
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Action failed');
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (totalSec: number) => {
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="bg-surface-card border border-border rounded-xl p-6 relative overflow-hidden">
        <h3 className="text-lg font-semibold text-text-primary mb-4 flex items-center gap-2">
            <Clock size={20} className="text-primary-500" />
            Live Attendance
        </h3>

        {/* Hidden canvas for processing */}
        <canvas ref={canvasRef} className="hidden" />

        <div className="flex flex-col items-center justify-center py-4">
            
            {/* Show Timer unless camera is active or previewing */}
            {!cameraActive && !photoPreviewUrl && (
              <>
                <div className="text-4xl font-mono text-text-primary mb-2 font-bold tracking-wider">
                   {formatTime(timerSec)}
                </div>
                <p className="text-sm text-text-muted mb-6">Total Accumulated Time Today</p>
              </>
            )}

            {error && (
              <div className="w-full bg-error-500/10 text-error-500 text-sm p-3 rounded mb-4 text-center">
                {error}
              </div>
            )}

            {/* Default View: Start Buttons */}
            {!cameraActive && !photoPreviewUrl && (
              <div className="flex justify-center w-full gap-4">
                 <button 
                    onClick={() => startCamera('check-in')} 
                    disabled={loading || isCheckedIn}
                    className="flex-1 sm:w-auto bg-primary-600 hover:bg-primary-500 text-white font-medium px-8 py-3 rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg hover:shadow-primary-500/25 disabled:opacity-50 disabled:hover:shadow-none"
                 >
                    <MapPin size={20} />
                    Check In
                 </button>
                 <button 
                    onClick={() => startCamera('check-out')} 
                    disabled={loading || !isCheckedIn}
                    className="flex-1 sm:w-auto bg-danger-600 hover:bg-danger-500 text-white font-medium px-8 py-3 rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg hover:shadow-danger-500/25 disabled:opacity-50 disabled:hover:shadow-none"
                 >
                    <LogOut size={20} />
                    Check Out
                 </button>
              </div>
            )}

            {/* Camera View */}
            <div className={`w-full flex-col items-center flex ${cameraActive ? 'flex' : 'hidden'}`}>
               <div className="w-full max-w-sm rounded-lg overflow-hidden border border-border bg-background mb-4 shadow-sm">
                  <video ref={videoRef} autoPlay playsInline muted className="w-full h-auto object-cover aspect-video" />
               </div>
               
               <div className="flex gap-3 w-full max-w-sm">
                  <button 
                    onClick={cancelAction}
                    className="flex-1 bg-surface py-2.5 rounded-lg border border-border hover:bg-surface-hover transition-colors text-text-secondary text-sm font-medium"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={capturePhoto}
                    className="flex-1 bg-primary-600 hover:bg-primary-500 text-white py-2.5 rounded-lg transition-colors shadow flex items-center justify-center gap-2 text-sm font-medium"
                  >
                    <Camera size={16} /> Capture
                  </button>
               </div>
            </div>

            {/* Preview View */}
            {photoPreviewUrl && !cameraActive && (
               <div className="w-full flex-col items-center flex relative">
                  {loading && (
                    <div className="absolute inset-0 z-10 bg-background/80 backdrop-blur-sm flex flex-col items-center justify-center rounded-lg border border-border">
                      <Clock className="animate-spin text-primary-500 mb-2" size={32} />
                      <p className="text-sm font-medium text-text-primary">Processing...</p>
                    </div>
                  )}
                  <div className="w-full max-w-sm rounded-lg overflow-hidden border border-border mb-4 shadow-sm relative">
                     <img src={photoPreviewUrl} alt="Selfie Preview" className="w-full h-auto object-cover aspect-video" />
                  </div>
                  
                  <div className="w-full max-w-sm mb-4">
                    <label className="block text-sm font-medium text-text-secondary mb-1">
                      Remarks <span className="text-error-500">*</span>
                    </label>
                    <textarea 
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder={`Enter ${actionType === 'check-in' ? 'check-in' : 'check-out'} remarks...`}
                      className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                      rows={2}
                      disabled={loading}
                    />
                  </div>
                  
                  <div className="flex gap-3 w-full max-w-sm">
                    <button 
                      onClick={retakePhoto}
                      disabled={loading}
                      className="flex-1 bg-surface py-2.5 rounded-lg border border-border hover:bg-surface-hover transition-colors text-text-secondary flex items-center justify-center gap-2 text-sm font-medium disabled:opacity-50"
                    >
                      <RefreshCcw size={16} /> Retake
                    </button>
                    <button 
                      onClick={submitAction}
                      disabled={loading}
                      className={`flex-1 text-white py-2.5 rounded-lg transition-colors shadow flex items-center justify-center gap-2 text-sm font-medium disabled:opacity-50 ${actionType === 'check-in' ? 'bg-primary-600 hover:bg-primary-500' : 'bg-danger-600 hover:bg-danger-500'}`}
                    >
                      {loading ? <Clock className="animate-spin" size={16} /> : <CheckCircle size={16} />}
                      Submit {actionType === 'check-in' ? 'Check In' : 'Check Out'}
                    </button>
                  </div>
               </div>
            )}

        </div>
    </div>
  );
}
