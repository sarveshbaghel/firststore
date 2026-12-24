'use client';

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface RiderLeafletMapProps {
  riderPos?: { lat: number; lng: number } | null;
  pickupPos?: { lat: number; lng: number; label?: string } | null;
  dropoffPos?: { lat: number; lng: number; label?: string } | null;
}

const DEFAULT_CENTER: [number, number] = [26.8549, 75.8189];

export default function RiderLeafletMap({
  riderPos,
  pickupPos,
  dropoffPos,
}: RiderLeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] = riderPos
      ? [riderPos.lat, riderPos.lng]
      : pickupPos
      ? [pickupPos.lat, pickupPos.lng]
      : DEFAULT_CENTER;

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 14,
      zoomControl: true,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const points: [number, number][] = [];

    if (pickupPos) {
      const p: [number, number] = [pickupPos.lat, pickupPos.lng];
      points.push(p);
      const pickupIcon = L.divIcon({
        className: '',
        html: `<div style="width:16px;height:16px;border-radius:9999px;background:#1F7A4D;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      L.marker(p, { icon: pickupIcon })
        .bindPopup(pickupPos.label || 'Pickup Store')
        .addTo(group);
    }

    if (dropoffPos) {
      const d: [number, number] = [dropoffPos.lat, dropoffPos.lng];
      points.push(d);
      const dropIcon = L.divIcon({
        className: '',
        html: `<div style="width:18px;height:18px;border-radius:9999px;background:#DC2626;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      L.marker(d, { icon: dropIcon })
        .bindPopup(dropoffPos.label || 'Customer Dropoff')
        .addTo(group);
    }

    if (riderPos) {
      const r: [number, number] = [riderPos.lat, riderPos.lng];
      points.push(r);
      const riderIcon = L.divIcon({
        className: '',
        html: `<div style="width:16px;height:16px;border-radius:9999px;background:#0EA5E9;border:3px solid #fff;box-shadow:0 0 0 4px rgba(14,165,233,0.25);"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      L.marker(r, { icon: riderIcon }).bindPopup('Your Live Location').addTo(group);
    }

    if (pickupPos && dropoffPos) {
      const routeCoords: [number, number][] = [
        [pickupPos.lat, pickupPos.lng],
        ...(riderPos ? ([[riderPos.lat, riderPos.lng]] as [number, number][]) : []),
        [dropoffPos.lat, dropoffPos.lng],
      ];
      L.polyline(routeCoords, {
        color: '#1F7A4D',
        weight: 4,
        opacity: 0.9,
      }).addTo(group);
    }

    if (points.length >= 2) {
      map.fitBounds(L.latLngBounds(points), { padding: [28, 28], maxZoom: 15 });
    } else if (points.length === 1) {
      map.setView(points[0], 14);
    }
  }, [riderPos, pickupPos, dropoffPos]);

  return (
    <div
      ref={containerRef}
      className="w-full h-44 rounded-xl overflow-hidden border border-[#E5EFE7] z-0"
      aria-label="Live delivery map"
    />
  );
}
