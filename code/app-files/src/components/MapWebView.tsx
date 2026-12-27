import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { Plan } from '../core';

/** Leaflet + OpenStreetMap tiles inside a WebView: free, no API key, works the same on Android and iOS. */
export default function MapWebView({ points, center }: { points: Plan['mapPoints']; center: { lat: number; lon: number } }) {
  const html = useMemo(() => {
    const data = JSON.stringify(points).replace(/</g, '\\u003c');
    return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>html,body,#map{height:100%;margin:0}.n{background:#0F766E;color:#fff;border-radius:50%;width:26px;height:26px;line-height:22px;text-align:center;font:bold 13px sans-serif;border:2px solid #fff;box-shadow:0 1px 4px #0006}</style></head>
<body><div id="map"></div><script>
var pts=${data};var map=L.map('map',{zoomControl:true});
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);
var b=[];pts.forEach(function(p){L.marker([p.lat,p.lon],{icon:L.divIcon({className:'',html:'<div class="n">'+p.n+'</div>',iconSize:[26,26]})}).addTo(map).bindPopup('<b>'+p.n+'. '+String(p.name).replace(/</g,'&lt;')+'</b>');b.push([p.lat,p.lon]);});
if(b.length){map.fitBounds(b,{padding:[30,30],maxZoom:15});}else{map.setView([${center.lat},${center.lon}],11);}
</script></body></html>`;
  }, [points, center.lat, center.lon]);
  const [failed, setFailed] = useState('');
  const first = points[0];
  return (
    <View style={{ height: 300, marginBottom: 12 }}>
      {/* No overflow:hidden / borderRadius on the parent: that makes WebView render blank on some Android phones */}
      <WebView style={{ height: 280, backgroundColor: '#E5E7EB' }} originWhitelist={['*']} source={{ html, baseUrl: 'https://tripforge.local/' }} javaScriptEnabled domStorageEnabled nestedScrollEnabled
        startInLoadingState renderLoading={() => <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E5E7EB' }}><ActivityIndicator color="#0F766E" /></View>}
        onError={(e: any) => setFailed(e?.nativeEvent?.description || 'The map could not load')} onHttpError={() => setFailed('Map tiles could not be downloaded')}
        onShouldStartLoadWithRequest={(r: any) => { if (r.url.startsWith('http') && !/unpkg\.com|openstreetmap\.org|about:blank|tripforge\.local/.test(r.url)) { Linking.openURL(r.url); return false; } return true; }} />
      {first ? <Text onPress={() => Linking.openURL(first.link)} style={{ color: '#0F766E', marginTop: 4, fontWeight: '600' }}>{failed ? `${failed}. ` : ''}Open the first stop in Google Maps</Text> : failed ? <Text style={{ color: '#B91C1C', marginTop: 4 }}>{failed}</Text> : null}
    </View>
  );
}
