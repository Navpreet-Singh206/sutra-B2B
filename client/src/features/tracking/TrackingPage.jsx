import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import { io } from "socket.io-client";
import { useTranslation } from "react-i18next";
import { apiRequest } from "../../api/auth.js";
import { useAuth } from "../../context/AuthContext.jsx";
import "leaflet/dist/leaflet.css";

function formatEta(value, t) {
  if (!value) {
    return t("tracking.etaUnavailable");
  }
  const arrival = new Date(value);
  const minutes = Math.max(0, Math.round((arrival.getTime() - Date.now()) / 60_000));
  if (minutes < 60) {
    return t("tracking.minutesAway", { minutes });
  }
  return t("tracking.hourAway", { hours: Math.floor(minutes / 60), minutes: minutes % 60 });
}

function toLatLng(point) {
  return point?.coordinates?.length === 2
    ? [point.coordinates[1], point.coordinates[0]]
    : null;
}

function MapUpdater({ center }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center);
  }, [center, map]);
  return null;
}

function ShipmentMap({ shipment, t }) {
  const current = toLatLng(shipment.currentLocation);
  const origin = toLatLng(shipment.origin);
  const destination = toLatLng(shipment.destination);
  const center = current || origin || destination || [32.7266, 74.857];
  const route = shipment.route?.coordinates?.map(([longitude, latitude]) => [latitude, longitude]) || [];

  return (
    <div className="mt-4 h-72 overflow-hidden rounded-xl border border-sutra-line">
      <MapContainer center={center} zoom={current || destination ? 11 : 8} scrollWheelZoom={false} className="h-full w-full">
        <MapUpdater center={center} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {route.length > 1 ? <Polyline positions={route} pathOptions={{ color: "#315d4a", weight: 5 }} /> : null}
        {origin ? (
          <CircleMarker center={origin} radius={7} pathOptions={{ color: "#315d4a", fillOpacity: 1 }}>
            <Popup>{t("tracking.pickup")} · {shipment.sellerBusiness.name}</Popup>
          </CircleMarker>
        ) : null}
        {destination ? (
          <CircleMarker center={destination} radius={7} pathOptions={{ color: "#b45309", fillOpacity: 1 }}>
            <Popup>{t("tracking.deliveredTo")} · {shipment.buyerBusiness.name}</Popup>
          </CircleMarker>
        ) : null}
        {current ? (
          <CircleMarker center={current} radius={10} pathOptions={{ color: "#1d4ed8", fillColor: "#60a5fa", fillOpacity: 1 }}>
            <Popup>{t("tracking.latestLocation")}</Popup>
          </CircleMarker>
        ) : null}
      </MapContainer>
    </div>
  );
}

function TrackingPage() {
  const { accessToken, user } = useAuth();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const socketRef = useRef(null);
  const watchersRef = useRef(new Map());
  const lastSentAtRef = useRef(new Map());
  const [selectedDrivers, setSelectedDrivers] = useState({});
  const [notice, setNotice] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [connection, setConnection] = useState("connecting");
  const isSeller = ["supplier", "dealer"].includes(user.role);
  const isDriver = user.role === "driver";
  const shipmentsQuery = useQuery({
    queryKey: ["shipments", accessToken],
    queryFn: () => apiRequest("/shipments", { token: accessToken }),
    refetchInterval: 30_000
  });
  const driversQuery = useQuery({
    queryKey: ["shipment-drivers", accessToken],
    queryFn: () => apiRequest("/shipments/drivers", { token: accessToken }),
    enabled: isSeller
  });

  useEffect(() => {
    const socket = io({
      path: "/socket.io",
      auth: { token: accessToken },
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10_000,
      timeout: 10_000
    });
    socketRef.current = socket;
    socket.on("connect", () => setConnection("connected"));
    socket.on("disconnect", () => setConnection("offline"));
    socket.on("connect_error", () => setConnection("offline"));
    socket.on("shipment:updated", (updatedShipment) => {
      queryClient.setQueryData(["shipments", accessToken], (current) =>
        current
          ? {
              ...current,
              shipments: current.shipments.map((shipment) =>
                shipment.id === updatedShipment.id ? updatedShipment : shipment
              )
            }
          : current
      );
    });
    socket.on("shipment:delay", ({ message }) => {
      setNotice(message || t("tracking.delayedNotice"));
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [accessToken, queryClient, t]);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket?.connected || !shipmentsQuery.data?.shipments) {
      return;
    }
    shipmentsQuery.data.shipments.forEach((shipment) => {
      socket.emit("shipment:subscribe", { shipmentId: shipment.id }, (result) => {
        if (!result?.ok) {
          setErrorMessage(result?.message || t("common.tryAgain"));
        }
      });
    });
  }, [connection, shipmentsQuery.data, t]);

  useEffect(
    () => () => {
      watchersRef.current.forEach((watcherId) => navigator.geolocation?.clearWatch(watcherId));
      watchersRef.current.clear();
    },
    []
  );

  const assignMutation = useMutation({
    mutationFn: ({ shipmentId, driverId }) =>
      apiRequest(`/shipments/${shipmentId}/driver`, {
        method: "PATCH",
        body: { driverId },
        token: accessToken
      }),
    onSuccess: async (result) => {
      setNotice(`${t("tracking.assignDriver")}: ${result.shipment.driver.fullName}`);
      setErrorMessage("");
      await queryClient.invalidateQueries({ queryKey: ["shipments"] });
    },
    onError: (error) => setErrorMessage(error.message)
  });

  function applyShipmentUpdate(updatedShipment) {
    queryClient.setQueryData(["shipments", accessToken], (current) =>
      current
        ? {
            ...current,
            shipments: current.shipments.map((shipment) =>
              shipment.id === updatedShipment.id ? updatedShipment : shipment
            )
          }
        : current
    );
  }

  function sendLocation(shipmentId, coordinates) {
    const location = { coordinates: [coordinates.longitude, coordinates.latitude] };
    const socket = socketRef.current;
    if (socket?.connected) {
      socket.emit("shipment:location", { shipmentId, location }, (result) => {
        if (!result?.ok) {
          setErrorMessage(result?.message || t("common.tryAgain"));
          return;
        }
        applyShipmentUpdate(result.shipment);
        setErrorMessage("");
      });
      return;
    }
    apiRequest(`/shipments/${shipmentId}/location`, {
      method: "PATCH",
      body: { location },
      token: accessToken
    })
      .then(({ shipment }) => {
        applyShipmentUpdate(shipment);
        setErrorMessage("");
      })
      .catch((error) => setErrorMessage(error.message));
  }

  function toggleLocationSharing(shipmentId) {
    if (watchersRef.current.has(shipmentId)) {
      navigator.geolocation.clearWatch(watchersRef.current.get(shipmentId));
      watchersRef.current.delete(shipmentId);
      setNotice(t("tracking.pauseSharing"));
      return;
    }
    if (!navigator.geolocation) {
      setErrorMessage(t("tracking.locationUnsupported"));
      return;
    }
    setErrorMessage("");
    const watcherId = navigator.geolocation.watchPosition(
      (position) => {
        const now = Date.now();
        const lastSentAt = lastSentAtRef.current.get(shipmentId) || 0;
        if (now - lastSentAt < 15_000) {
          return;
        }
        lastSentAtRef.current.set(shipmentId, now);
        sendLocation(shipmentId, {
          longitude: position.coords.longitude,
          latitude: position.coords.latitude
        });
        setNotice(t("tracking.locationShared"));
      },
      () => setErrorMessage(t("tracking.locationError")),
      { enableHighAccuracy: false, maximumAge: 15_000, timeout: 20_000 }
    );
    watchersRef.current.set(shipmentId, watcherId);
    setNotice(t("tracking.waitingLocation"));
  }

  const shipments = shipmentsQuery.data?.shipments || [];

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <p className="text-sm font-semibold text-sutra-leaf">{t("tracking.eyebrow")}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-sutra-ink">
        {isDriver ? t("tracking.driverTitle") : t("tracking.title")}
      </h1>
      <p className="mt-2 text-base leading-6 text-sutra-muted">
        {t("tracking.intro")}
      </p>

      <p className={`mt-4 rounded-xl px-4 py-3 text-sm ${connection === "connected" ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900"}`}>
        {connection === "connected"
          ? t("tracking.live")
          : t("tracking.reconnecting")}
      </p>
      {notice ? <p role="status" className="mt-3 rounded-xl border border-sutra-line bg-white px-4 py-3 text-sm text-sutra-ink">{notice}</p> : null}
      {errorMessage ? <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{errorMessage}</p> : null}

      {shipmentsQuery.isPending ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {[1, 2].map((item) => <div className="h-80 animate-pulse rounded-2xl bg-slate-200/70" key={item} />)}
        </div>
      ) : shipmentsQuery.isError ? (
        <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {shipmentsQuery.error.message}{" "}
          <button className="font-semibold underline" type="button" onClick={() => shipmentsQuery.refetch()}>{t("common.tryAgain")}</button>
        </p>
      ) : shipments.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-sutra-line bg-white p-8 text-center">
          <h2 className="text-lg font-semibold text-sutra-ink">{t("tracking.emptyTitle")}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-sutra-muted">
            {t("tracking.emptyBody")}
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {shipments.map((shipment) => (
            <article key={shipment.id} className="rounded-2xl border border-sutra-line bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-sutra-muted">
                    {isDriver ? t("tracking.deliveringFor") : t("tracking.from")}{" "}
                    <span className="font-semibold text-sutra-ink">
                      {isDriver ? shipment.buyerBusiness.name : shipment.sellerBusiness.name}
                    </span>
                  </p>
                  <h2 className="mt-1 text-lg font-semibold text-sutra-ink">
                    {isDriver ? t("tracking.delivery") : t("tracking.to", { name: shipment.buyerBusiness.name })}
                  </h2>
                </div>
                <span className="rounded-full bg-sutra-paper px-3 py-1.5 text-xs font-semibold text-sutra-leaf">
                  {t(`tracking.statuses.${shipment.status}`, { defaultValue: t("tracking.statuses.in_transit") })}
                </span>
              </div>
              <p className="mt-2 text-sm font-medium text-sutra-ink">{formatEta(shipment.estimatedArrivalAt, t)}</p>
              {shipment.status === "delayed" ? (
                <p className="mt-2 text-sm text-amber-800">{t("tracking.delayedNotice")}</p>
              ) : null}
              <ShipmentMap shipment={shipment} t={t} />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-sutra-muted">
                  {shipment.driver ? t("tracking.driver", { name: shipment.driver.fullName }) : t("tracking.noDriver")}
                  {shipment.lastLocationAt ? ` · Updated ${new Intl.DateTimeFormat("en-IN", { timeStyle: "short" }).format(new Date(shipment.lastLocationAt))}` : ""}
                </span>
                {shipment.driver?.phone ? (
                  <a className="min-h-10 rounded-lg px-3 py-2 font-semibold text-sutra-leaf hover:bg-sutra-paper" href={`tel:${shipment.driver.phone}`}>{t("tracking.callDriver")}</a>
                ) : null}
              </div>
              {shipment.destination ? (
                <a
                  className="mt-2 inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-sutra-leaf hover:bg-sutra-paper"
                  href={`https://www.google.com/maps/dir/?api=1&destination=${shipment.destination.coordinates[1]},${shipment.destination.coordinates[0]}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("tracking.mapLink")}
                </a>
              ) : (
                <p className="mt-2 text-sm text-sutra-muted">{t("tracking.locationsMissing")}</p>
              )}
              {isSeller && shipment.status !== "delivered" ? (
                <>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <select
                    className="min-h-11 min-w-0 flex-1 rounded-xl border border-sutra-line bg-white px-3 text-sm"
                    value={selectedDrivers[shipment.id] || shipment.driver?.id || ""}
                    onChange={(event) => setSelectedDrivers((current) => ({ ...current, [shipment.id]: event.target.value }))}
                  >
                    <option value="">{t("tracking.pickDriver")}</option>
                    {(driversQuery.data?.drivers || []).map((driver) => (
                      <option key={driver.id} value={driver.id}>{driver.fullName} · {driver.phone}</option>
                    ))}
                  </select>
                  <button
                    className="min-h-11 rounded-xl border border-sutra-line px-4 text-sm font-semibold text-sutra-leaf disabled:opacity-50"
                    type="button"
                    disabled={!selectedDrivers[shipment.id] && !shipment.driver?.id || assignMutation.isPending}
                    onClick={() => assignMutation.mutate({
                      shipmentId: shipment.id,
                      driverId: selectedDrivers[shipment.id] || shipment.driver.id
                    })}
                  >
                    {assignMutation.isPending ? t("tracking.saving") : t("tracking.assignDriver")}
                  </button>
                </div>
                {driversQuery.isError ? (
                  <p role="alert" className="mt-2 text-sm text-red-700">{driversQuery.error.message}</p>
                ) : driversQuery.data?.drivers.length === 0 ? (
                  <p className="mt-2 text-sm text-sutra-muted">
                    No driver account yet. Ask your driver to create an account with the Delivery driver role.
                  </p>
                ) : null}
                </>
              ) : null}
              {isDriver && shipment.status !== "delivered" ? (
                <button
                  className="mt-3 min-h-12 w-full rounded-xl bg-sutra-leaf px-4 font-semibold text-white hover:bg-sutra-leaf-dark"
                  type="button"
                  onClick={() => toggleLocationSharing(shipment.id)}
                >
                  {watchersRef.current.has(shipment.id) ? "Pause location sharing" : "Share my location"}
                </button>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

export default TrackingPage;
