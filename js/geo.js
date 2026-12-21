/* geo.js: hand-traced Southwestern Ontario, [lat, lon] pairs, engraved-plate accuracy
   (good to a few km, not survey grade). Shared by the descent and the frontier map. */
(function(){
'use strict';
const GEO={};
GEO.bounds={latMin:41.6,latMax:45.6,lonMin:-82.75,lonMax:-77.85};

/* Water bodies as closed polygons (parts outside the bounds are fine; clip when drawing). */
GEO.water=[
  {name:'Lake Huron',label:[44.25,-82.25],pts:[
    [42.99,-82.42],[43.10,-82.18],[43.20,-82.02],[43.31,-81.76],[43.45,-81.71],[43.56,-81.70],[43.74,-81.72],[43.92,-81.74],[44.07,-81.75],
    [44.18,-81.64],[44.32,-81.53],[44.44,-81.40],[44.50,-81.37],[44.63,-81.27],[44.73,-81.27],[44.86,-81.33],[44.98,-81.37],[45.10,-81.50],[45.25,-81.66],
    [45.27,-81.55],[45.24,-81.29],[45.11,-81.26],[44.99,-81.25],[44.95,-81.02],[44.87,-81.10],[44.74,-81.14],[44.66,-81.00],[44.57,-80.94],
    [44.61,-80.78],[44.61,-80.59],[44.56,-80.45],[44.50,-80.22],[44.52,-80.02],[44.58,-79.98],[44.70,-79.95],[44.77,-79.93],[44.75,-79.88],
    [44.87,-79.82],[45.05,-79.90],[45.20,-80.00],[45.34,-80.03],[45.60,-80.10],
    [45.60,-83.40],[44.05,-83.40],[43.80,-82.62],[43.43,-82.54],[43.27,-82.53],[43.00,-82.43]]},
  {name:'Lake St. Clair',label:[42.42,-82.66],pts:[
    [42.33,-82.47],[42.40,-82.43],[42.52,-82.48],[42.60,-82.62],[42.56,-82.80],[42.45,-82.88],[42.36,-82.84],[42.31,-82.68]]},
  {name:'Lake Erie',label:[42.25,-81.10],pts:[
    [42.90,-78.92],[42.88,-79.25],[42.85,-79.58],[42.84,-79.80],[42.80,-80.05],[42.78,-80.20],[42.66,-80.33],[42.58,-80.25],[42.545,-80.05],
    [42.57,-80.30],[42.60,-80.46],[42.64,-80.81],[42.66,-81.22],[42.57,-81.45],[42.50,-81.63],[42.38,-81.76],[42.27,-81.85],[42.25,-81.91],
    [42.16,-82.20],[42.08,-82.45],[41.91,-82.51],[42.04,-82.60],[42.03,-82.74],[42.00,-82.93],[42.10,-83.11],
    [41.95,-83.20],[41.60,-83.20],[41.60,-81.35],[41.75,-81.10],[41.90,-80.80],[42.13,-80.08],[42.48,-79.33],[42.88,-78.90]]},
  {name:'Lake Ontario',label:[43.58,-78.55],pts:[
    [43.26,-79.07],[43.21,-79.25],[43.20,-79.56],[43.28,-79.82],[43.32,-79.80],[43.44,-79.67],[43.55,-79.56],[43.63,-79.38],[43.70,-79.23],
    [43.82,-79.08],[43.84,-79.02],[43.86,-78.85],[43.89,-78.68],[43.90,-78.59],[43.95,-78.29],[43.96,-78.16],[43.98,-77.80],
    [43.28,-77.80],[43.34,-78.72],[43.27,-79.05]]},
  {name:'Lake Simcoe',label:[44.42,-79.36],pts:[
    [44.38,-79.69],[44.35,-79.55],[44.25,-79.47],[44.30,-79.25],[44.45,-79.15],[44.58,-79.25],[44.62,-79.40],[44.50,-79.50],[44.42,-79.60]]},
];

/* Linear features */
GEO.lines=[
  {name:'Niagara Escarpment',kind:'escarpment',pts:[[43.15,-79.20],[43.20,-79.55],[43.24,-79.90],[43.40,-79.92],[43.52,-79.92],[43.65,-79.97],[43.85,-80.03],[44.02,-80.08],[44.25,-80.20],[44.50,-80.32],[44.55,-80.62],[44.56,-80.95],[44.75,-81.10],[45.00,-81.28],[45.24,-81.40]]},
  {name:'Oak Ridges Moraine',kind:'moraine',pts:[[43.97,-79.95],[43.99,-79.70],[44.00,-79.45],[44.02,-79.15],[44.03,-78.90],[44.05,-78.60],[44.08,-78.30],[44.12,-78.05]]},
  {name:'Grand River',kind:'river',pts:[[44.17,-80.40],[43.95,-80.39],[43.70,-80.38],[43.60,-80.45],[43.47,-80.46],[43.36,-80.31],[43.14,-80.26],[43.07,-79.95],[42.90,-79.62],[42.85,-79.58]]},
  {name:'Thames River',kind:'river',pts:[[43.37,-80.98],[43.26,-81.14],[43.10,-81.20],[42.98,-81.25],[42.85,-81.55],[42.65,-81.85],[42.40,-82.18],[42.32,-82.47]]},
  {name:'Maitland River',kind:'river',pts:[[43.73,-80.95],[43.89,-81.31],[43.80,-81.55],[43.74,-81.72]]},
  {name:'Nith River',kind:'river',pts:[[43.62,-80.88],[43.50,-80.73],[43.38,-80.62],[43.24,-80.45],[43.20,-80.38]]},
  {name:'Saugeen River',kind:'river',pts:[[44.05,-80.65],[44.12,-80.95],[44.20,-81.18],[44.50,-81.37]]},
];

/* Places Jonathan has actually worked, studied or lived */
GEO.stations=[
  {id:'kitchener',name:'Kitchener',lat:43.4516,lon:-80.4925,note:'Upside Robotics · 3 co-op terms'},
  {id:'guelph',name:'Guelph',lat:43.5448,lon:-80.2482,note:'University of Guelph'},
  {id:'bluemtn',name:'Blue Mountain',lat:44.5014,lon:-80.3163,note:'Skiing'},
  {id:'chatham',name:'Chatham',lat:42.404,lon:-82.185,note:'South-west limit of field work'},
  {id:'paisley',name:'Paisley',lat:44.303,lon:-81.272,note:'North limit of field work'},
  {id:'wallenstein',name:'Wallenstein',lat:43.70,lon:-80.65,note:'Earthscape Play summers',minor:true},
];
GEO.cities=[
  {name:'Toronto',lat:43.65,lon:-79.38},{name:'London',lat:42.98,lon:-81.25},{name:'Hamilton',lat:43.25,lon:-79.87},
  {name:'Stratford',lat:43.37,lon:-80.98},{name:'Owen Sound',lat:44.57,lon:-80.94},{name:'Barrie',lat:44.39,lon:-79.69},
  {name:'Windsor',lat:42.31,lon:-83.03},{name:'Sarnia',lat:42.97,lon:-82.40},{name:'Goderich',lat:43.74,lon:-81.71},
];

/* Equirectangular projection around (lat0,lon0): returns [x,y] in degrees-of-latitude units,
   x east, y DOWN (screen convention). */
GEO.proj=function(lat,lon,lat0,lon0){const k=Math.cos(lat0*Math.PI/180);return[(lon-lon0)*k,-(lat-lat0)]};
GEO.unproj=function(x,y,lat0,lon0){const k=Math.cos(lat0*Math.PI/180);return[lat0-y,lon0+x/k]};
/* great-circle distance (km) and initial bearing (deg) */
GEO.distBearing=function(lat1,lon1,lat2,lon2){
  const R=6371,r=Math.PI/180,p1=lat1*r,p2=lat2*r,dp=(lat2-lat1)*r,dl=(lon2-lon1)*r;
  const a=Math.sin(dp/2)**2+Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)**2,d=2*R*Math.asin(Math.sqrt(a));
  const y=Math.sin(dl)*Math.cos(p2),x=Math.cos(p1)*Math.sin(p2)-Math.sin(p1)*Math.cos(p2)*Math.cos(dl);
  return{km:d,deg:(Math.atan2(y,x)/r+360)%360};
};
window.GEO=GEO;
})();
