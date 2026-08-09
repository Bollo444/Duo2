import { useEffect, useState, useCallback } from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useAuth } from '@/hooks/useAuth';

// Fix Leaflet default marker icon paths in bundled setups
// @ts-expect-error - Leaflet Icon Default types mismatch
if (typeof window !== 'undefined' && L && L.Icon && L.Icon.Default) {
  delete L.Icon.Default.prototype._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  });
}
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { MapPin, Navigation, Clock, RefreshCw, AlertCircle, Loader2 } from 'lucide-react';

interface LocationShare {
    id: string;
    latitude: number;
    longitude: number;
    expires_at: string;
    user_id: string;
    couple_id: string;
    updated_at: string;
    created_at: string;
}

export function LocationView() {
    const { user, couple, partner } = useAuth();
    const [myLocation, setMyLocation] = useState<LocationShare | null>(null);
    const [partnerLocation, setPartnerLocation] = useState<LocationShare | null>(null);
    const [loading, setLoading] = useState(false);
    const [initialLoading, setInitialLoading] = useState(true);
    const [locationPermission, setLocationPermission] = useState<PermissionState | null>(null);
    const [geoError, setGeoError] = useState<string | null>(null);
    const [recenterCount, setRecenterCount] = useState(0);

    // Check geolocation permission on mount
    useEffect(() => {
        const checkPermission = async () => {
            if (!navigator.permissions) {
                setLocationPermission('prompt');
                return;
            }
            try {
                const result = await navigator.permissions.query({ name: 'geolocation' });
                setLocationPermission(result.state);
                result.addEventListener('change', () => {
                    setLocationPermission(result.state);
                });
            } catch (e) {
                setLocationPermission('prompt');
            }
        };
        checkPermission();
    }, []);

    // Fetch locations function
    const fetchLocations = useCallback(async () => {
        if (!couple) return;
        
        const { data, error } = await supabase
            .from('location_shares')
            .select('*')
            .eq('couple_id', couple.id)
            .gt('expires_at', new Date().toISOString());

        if (error) {
            console.error('Error fetching locations:', error);
            return;
        }

        if (data) {
            const myShare = data.find(l => l.user_id === user?.id);
            const partnerShare = data.find(l => l.user_id === partner?.user_id);
            
            setMyLocation(myShare || null);
            setPartnerLocation(partnerShare || null);
        }
    }, [couple, user?.id, partner?.user_id]);

    // Initial load of active shares and postgres real-time updates
    useEffect(() => {
        if (!couple) {
            setInitialLoading(false);
            return;
        }
        
        const init = async () => {
            await fetchLocations();
            setInitialLoading(false);
        };
        init();

        const channel = supabase
            .channel(`location_updates_${couple.id}`)
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'location_shares',
                    filter: `couple_id=eq.${couple.id}`,
                },
                (payload) => {
                    console.log('Location update received:', payload);
                    fetchLocations();
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [couple?.id, fetchLocations]);

    // Check for expired locations periodically
    useEffect(() => {
        const expiryInterval = setInterval(() => {
            const now = new Date();
            setMyLocation(prev => (prev && new Date(prev.expires_at) <= now) ? null : prev);
            setPartnerLocation(prev => (prev && new Date(prev.expires_at) <= now) ? null : prev);
        }, 15000);

        return () => {
            clearInterval(expiryInterval);
        };
    }, []);

    const shareLocation = async (durationMinutes: number) => {
        if (!user || !couple) return;
        setLoading(true);
        setGeoError(null);

        if (!navigator.geolocation) {
            toast.error("Geolocation is not supported by your browser");
            setGeoError("Geolocation is not supported by your browser");
            setLoading(false);
            return;
        }

        if (locationPermission === 'denied') {
            toast.error("Location access denied. Please enable it in your browser settings.");
            setGeoError("Location access denied. Please enable it in your browser settings.");
            setLoading(false);
            return;
        }

        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const expiresAt = new Date();
                expiresAt.setMinutes(expiresAt.getMinutes() + durationMinutes);

                const { data, error } = await supabase
                    .from('location_shares')
                    .upsert(
                        {
                            couple_id: couple.id,
                            user_id: user.id,
                            latitude: position.coords.latitude,
                            longitude: position.coords.longitude,
                            expires_at: expiresAt.toISOString(),
                        },
                        {
                            onConflict: 'couple_id,user_id',
                            ignoreDuplicates: false
                        }
                    )
                    .select()
                    .single();

                if (error) {
                    console.error('Location share error:', error);
                    toast.error("Failed to share location: " + error.message);
                } else {
                    toast.success(`Location shared for ${durationMinutes} minutes`);
                    if (data) {
                        setMyLocation(data);
                    }
                }
                setLoading(false);
            },
            (error) => {
                let errorMessage = "Unable to retrieve your location";
                switch (error.code) {
                    case error.PERMISSION_DENIED:
                        errorMessage = "Location access denied. Please enable it in your browser settings.";
                        setLocationPermission('denied');
                        break;
                    case error.POSITION_UNAVAILABLE:
                        errorMessage = "Location information is unavailable.";
                        break;
                    case error.TIMEOUT:
                        errorMessage = "Location request timed out. Please try again.";
                        break;
                }
                toast.error(errorMessage);
                setGeoError(errorMessage);
                console.error('Geolocation error:', error);
                setLoading(false);
            },
            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 60000
            }
        );
    };

    const updateMyLocation = async () => {
        if (!user || !couple || !myLocation) return;
        setLoading(true);

        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const { data, error } = await supabase
                    .from('location_shares')
                    .update({
                        latitude: position.coords.latitude,
                        longitude: position.coords.longitude,
                        updated_at: new Date().toISOString(),
                    })
                    .eq('id', myLocation.id)
                    .select()
                    .single();

                if (error) {
                    toast.error("Failed to update location");
                    console.error(error);
                } else {
                    toast.success("Location updated");
                    if (data) {
                        setMyLocation(data);
                    }
                }
                setLoading(false);
            },
            (error) => {
                toast.error("Unable to get current location");
                console.error(error);
                setLoading(false);
            },
            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 0
            }
        );
    };

    const stopSharing = async () => {
        if (!user || !couple) return;
        setLoading(true);
        
        const { error } = await supabase
            .from('location_shares')
            .delete()
            .eq('user_id', user.id)
            .eq('couple_id', couple.id);

        if (error) {
            toast.error("Failed to stop sharing");
            console.error(error);
        } else {
            toast.success("Location sharing stopped");
            setMyLocation(null);
        }
        setLoading(false);
    };

    const handleRecenter = () => {
        setRecenterCount(prev => prev + 1);
        toast.info("Centering map view...");
    };

    const defaultCenter = myLocation 
        ? { lat: myLocation.latitude, lng: myLocation.longitude }
        : partnerLocation
            ? { lat: partnerLocation.latitude, lng: partnerLocation.longitude }
            : { lat: 37.42, lng: -122.08 };

    const hasActiveShares = Boolean(myLocation || partnerLocation);

    if (initialLoading) {
        return (
            <div className="h-full flex flex-col items-center justify-center gap-4 p-4">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="text-muted-foreground">Loading location data...</p>
            </div>
        );
    }

    if (!couple) {
        return (
            <div className="h-full flex flex-col items-center justify-center gap-4 p-4">
                <AlertCircle className="h-12 w-12 text-muted-foreground" />
                <h3 className="text-lg font-medium">Pair Required</h3>
                <p className="text-muted-foreground text-center max-w-xs">
                    You need to be paired with a partner to use location sharing.
                </p>
            </div>
        );
    }

    const getTimeRemaining = (expiresAt: string) => {
        const now = new Date();
        const expires = new Date(expiresAt);
        const diff = expires.getTime() - now.getTime();
        if (diff <= 0) return 'Expired';
        const minutes = Math.floor(diff / 60000);
        if (minutes < 60) return `${minutes}m remaining`;
        const hours = Math.floor(minutes / 60);
        return `${hours}h ${minutes % 60}m remaining`;
    };

    return (
        <div className="h-full overflow-y-auto flex flex-col gap-4 p-4">
            <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-2xl font-semibold font-elegant bg-gradient-to-r from-primary to-rose-500 bg-clip-text text-transparent">
                        Live Location Tracking
                    </h2>
                    {hasActiveShares && (
                        <Button 
                            variant="outline" 
                            size="sm" 
                            onClick={handleRecenter}
                            className="text-xs flex items-center gap-1 border-primary/20 hover:bg-primary/5"
                        >
                            <Navigation className="w-3.5 h-3.5 text-primary" />
                            Recenter View
                        </Button>
                    )}
                </div>
                <p className="text-muted-foreground text-sm">
                    Keep each other close. View real-time interactive locations powered by OpenStreetMap. No setup required!
                </p>
            </div>

            {locationPermission === 'denied' && (
                <Card className="p-3 border-destructive bg-destructive/10">
                    <div className="flex items-center gap-2 text-destructive">
                        <AlertCircle className="h-4 w-4" />
                        <span className="text-sm">Location access denied. Please enable it in your browser settings.</span>
                    </div>
                </Card>
            )}

            {geoError && locationPermission !== 'denied' && (
                <Card className="p-3 border-yellow-500 bg-yellow-500/10">
                    <div className="flex items-center gap-2 text-yellow-600 dark:text-yellow-400">
                        <AlertCircle className="h-4 w-4" />
                        <span className="text-sm">{geoError}</span>
                    </div>
                </Card>
            )}

            <Card className="p-4 glass-card border-primary/10">
                <div className="flex flex-wrap gap-2 items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className={`h-3 w-3 rounded-full ${myLocation ? 'bg-green-500 animate-pulse' : 'bg-gray-300'}`} />
                        <div className="flex flex-col">
                            <span className="text-sm font-medium">
                                {myLocation ? 'You are sharing location' : 'Not sharing'}
                            </span>
                            {myLocation && (
                                <span className="text-xs text-muted-foreground">
                                    {getTimeRemaining(myLocation.expires_at)}
                                </span>
                            )}
                        </div>
                    </div>
                    
                    <div className="flex gap-2">
                        {!myLocation ? (
                            <>
                                <Button 
                                    size="sm" 
                                    variant="outline" 
                                    onClick={() => shareLocation(15)}
                                    disabled={loading || locationPermission === 'denied'}
                                    className="border-primary/20 hover:border-primary/50 text-xs"
                                >
                                    {loading ? (
                                        <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                                    ) : (
                                        <Clock className="w-3.5 h-3.5 mr-1 text-primary" />
                                    )}
                                    15m
                                </Button>
                                <Button 
                                    size="sm" 
                                    variant="outline" 
                                    onClick={() => shareLocation(60)}
                                    disabled={loading || locationPermission === 'denied'}
                                    className="border-primary/20 hover:border-primary/50 text-xs"
                                >
                                    {loading ? (
                                        <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                                    ) : (
                                        <Clock className="w-3.5 h-3.5 mr-1 text-primary" />
                                    )}
                                    1h
                                </Button>
                            </>
                        ) : (
                            <>
                                <Button 
                                    size="sm" 
                                    variant="outline" 
                                    onClick={updateMyLocation}
                                    disabled={loading}
                                    className="text-xs border-primary/20 hover:bg-primary/5"
                                >
                                    {loading ? (
                                        <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                                    ) : (
                                        <RefreshCw className="w-3.5 h-3.5 mr-1 text-primary" />
                                    )}
                                    Update
                                </Button>
                                <Button 
                                    size="sm" 
                                    variant="destructive" 
                                    onClick={stopSharing}
                                    disabled={loading}
                                    className="text-xs"
                                >
                                    Stop Sharing
                                </Button>
                            </>
                        )}
                    </div>
                </div>
            </Card>

            {partner && (
                <Card className="p-4 glass-card border-primary/10">
                    <div className="flex items-center gap-2">
                        <div className={`h-3 w-3 rounded-full ${partnerLocation ? 'bg-primary animate-pulse' : 'bg-gray-300'}`} />
                        <div className="flex flex-col">
                            <span className="text-sm font-medium text-foreground">
                                {partnerLocation 
                                    ? `${partner.display_name || 'Partner'} is sharing location` 
                                    : `${partner.display_name || 'Partner'} is not sharing`}
                            </span>
                            {partnerLocation && (
                                <span className="text-xs text-muted-foreground">
                                    {getTimeRemaining(partnerLocation.expires_at)}
                                </span>
                            )}
                        </div>
                    </div>
                </Card>
            )}

            <div className="flex-1 min-h-[400px] rounded-xl overflow-hidden border border-primary/15 relative z-0 shadow-sm bg-muted/5">
                {hasActiveShares ? (
                    <MapContainer 
                        key={`${myLocation?.latitude || defaultCenter.lat}-${myLocation?.longitude || defaultCenter.lng}-${recenterCount}`}
                        center={myLocation ? [myLocation.latitude, myLocation.longitude] : (partnerLocation ? [partnerLocation.latitude, partnerLocation.longitude] : [defaultCenter.lat, defaultCenter.lng])} 
                        zoom={14} 
                        style={{ width: '100%', height: '100%', minHeight: '400px' }}
                        scrollWheelZoom={true}
                    >
                        <TileLayer
                            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                        />
                        {myLocation && (
                            <Marker position={[myLocation.latitude, myLocation.longitude]}>
                                <Popup>
                                    <div className="text-center font-sans p-1">
                                        <strong className="text-primary block text-sm">You are here</strong>
                                        <span className="text-xs text-muted-foreground">{getTimeRemaining(myLocation.expires_at)}</span>
                                    </div>
                                </Popup>
                            </Marker>
                        )}
                        {partnerLocation && (
                            <Marker position={[partnerLocation.latitude, partnerLocation.longitude]}>
                                <Popup>
                                    <div className="text-center font-sans p-1">
                                        <strong className="text-blue-600 block text-sm">{partner?.display_name || 'Partner'}</strong>
                                        <span className="text-xs text-muted-foreground">{getTimeRemaining(partnerLocation.expires_at)}</span>
                                    </div>
                                </Popup>
                            </Marker>
                        )}
                    </MapContainer>
                ) : (
                    <div className="h-full w-full bg-secondary/15 flex flex-col items-center justify-center text-center p-6 min-h-[400px]">
                        <div className="p-4 rounded-full bg-primary/5 text-primary mb-4 border border-primary/10">
                            <MapPin className="h-10 w-10 text-primary" />
                        </div>
                        <h3 className="text-lg font-medium text-foreground">No Active Locations</h3>
                        <p className="text-muted-foreground max-w-xs mt-1 text-sm leading-relaxed">
                            Neither you nor your partner are currently sharing location. Tap a duration above to start sharing your live position.
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
}
