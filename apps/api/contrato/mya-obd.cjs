/* =====================================================================
   MYA · Descifrador OBD-II (ELM327) y semáforo de seguridad · v1.0.0
   Lo comparten la Super App (web) y MyaApp (React Native): no abre sockets.
   Regla: si una respuesta no se entiende, da error. Nunca «sin averías».
   ===================================================================== */
(function(raiz,crear){
  var api=crear();
  if(typeof module==='object'&&module.exports)module.exports=api;else raiz.MYAObd=api;
})(typeof self!=='undefined'?self:this,function(){
  'use strict';
  var LIM={voltajeRojo:18,voltajeAmbar:14.8,temperaturaRoja:105,temperaturaAmbar:97}; // 97 °C: decidido por Sergio el 03/12/2026

  function ObdError(codigo,mensaje){var e=new Error(mensaje);e.name='ObdError';e.codigo=codigo;return e}

  /* ---------- respuesta en bruto → líneas hexadecimales ---------- */
  var FALLOS=[
    [/UNABLE TO CONNECT/,'sin_conexion','El adaptador no conecta con el coche. Pon el contacto y repite.'],
    [/BUS INIT:?\s*\.*\s*ERROR|BUS ERROR|CAN ERROR|FB ERROR|BUS BUSY/,'bus','Error de comunicación con el coche.'],
    [/BUFFER FULL|DATA ERROR|RX ERROR|STOPPED|ERR\d\d|LV RESET|ACT ALERT|LP ALERT/,'respuesta_danada','La respuesta ha llegado cortada. Repite la lectura.'],
    [/NO DATA/,'sin_datos','El coche no responde a esta petición.']
  ];
  function lineas(bruto){
    var t=String(bruto==null?'':bruto).toUpperCase().replace(/>/g,'').replace(/SEARCHING\.*/g,'').replace(/BUS INIT:?\s*\.*\s*OK/g,'');
    for(var i=0;i<FALLOS.length;i++)if(FALLOS[i][0].test(t))throw ObdError(FALLOS[i][1],FALLOS[i][2]);
    var L=t.split(/[\r\n]+/).map(function(x){return x.replace(/\s+/g,'')}).filter(Boolean);
    if(L.some(function(x){return x==='?'}))throw ObdError('no_admitido','El adaptador no entiende la orden.');
    if(!L.length)throw ObdError('vacia','Respuesta vacía.');
    return L;
  }
  /* Une las tramas largas de CAN («014», «0:4902…», «1:…»). Dos centralitas mezcladas no se pueden separar sin cabeceras. */
  function mensajes(bruto){
    var L=lineas(bruto),largos=[],trozos=[],sueltas=[];
    L.forEach(function(x){
      if(/^[0-9A-F]{3}$/.test(x))largos.push(parseInt(x,16));
      else if(/^[0-9A-F]:/.test(x))trozos.push([parseInt(x[0],16),x.slice(2)]);
      else sueltas.push(x);
    });
    if(trozos.length||largos.length){
      if(largos.length!==1)throw ObdError('ambigua','Han respondido varias centralitas a la vez. Usa el Launch.');
      var hex='';
      trozos.forEach(function(t,i){
        if(t[0]!==i%16)throw ObdError('respuesta_danada','Faltan partes de la respuesta. Repite la lectura.');
        hex+=t[1];
      });
      if(hex.length<largos[0]*2)throw ObdError('respuesta_danada','Faltan partes de la respuesta. Repite la lectura.');
      sueltas.unshift(hex.slice(0,largos[0]*2));
    }
    return sueltas;
  }
  function bytes(hex){
    if(hex.length%2||/[^0-9A-F]/.test(hex))throw ObdError('respuesta_danada','La respuesta contiene datos dañados. Repite la lectura.');
    var b=[];for(var i=0;i<hex.length;i+=2)b.push(parseInt(hex.slice(i,i+2),16));return b;
  }
  function negativa(M,modo){
    if(M.some(function(x){return x.indexOf('7F'+modo)===0}))throw ObdError('rechazada','La centralita ha rechazado la petición.');
  }

  /* ---------- modo 03: códigos confirmados ----------
     CAN: 43 + nº de códigos + pares (bytes pares). Resto: 43 + tres pares (bytes impares).
     can: true/false si se conoce el protocolo (ATDPN); sin él se deduce por la longitud. */
  function codigo(a,b){
    return 'PCBU'[a>>6]+((a>>4)&3)+(a&15).toString(16).toUpperCase()+('0'+b.toString(16).toUpperCase()).slice(-2);
  }
  function leerDtc(bruto,can){
    var M=mensajes(bruto),R=M.filter(function(x){return x.indexOf('43')===0}),out=[];
    if(!R.length){negativa(M,'03');throw ObdError('sin_respuesta','La respuesta no es una lista de códigos.')}
    R.forEach(function(x){
      var b=bytes(x),esCan=can==null?b.length%2===0:can,i,fin;
      if(esCan){
        if(b.length<2||b.length<2+b[1]*2)throw ObdError('respuesta_danada','La lista de códigos está incompleta. Repite la lectura.');
        i=2;fin=2+b[1]*2;
      }else{
        if(b.length%2===0)throw ObdError('respuesta_danada','La lista de códigos está incompleta. Repite la lectura.');
        i=1;fin=b.length;
      }
      for(;i<fin;i+=2)if(b[i]||b[i+1]){var c=codigo(b[i],b[i+1]);if(out.indexOf(c)<0)out.push(c)}
    });
    return out;
  }
  function borradoAceptado(bruto){
    var M=mensajes(bruto);
    if(M.some(function(x){return /^44/.test(x)}))return true;
    negativa(M,'04');
    throw ObdError('sin_respuesta','La centralita no ha confirmado el borrado.');
  }

  /* ---------- VIN: completo (17) o nada ---------- */
  function leerVin(bruto){
    var M=mensajes(bruto).filter(function(x){return x.indexOf('4902')===0}),b=[];
    if(!M.length)return null;
    if(M[0].length>=40)b=bytes(M[0]).slice(3);
    else{
      var por={};
      M.forEach(function(x){var y=bytes(x);if(!por[y[2]])por[y[2]]=y.slice(3)});
      Object.keys(por).map(Number).sort(function(p,q){return p-q}).forEach(function(k){b=b.concat(por[k])});
    }
    var v=b.filter(function(n){return n!==0}).map(function(n){return String.fromCharCode(n)}).join('');
    return /^[A-HJ-NPR-Z0-9]{17}$/.test(v)?v:null;
  }

  /* ---------- modo 01 ---------- */
  var PIDS={
    '010C':[2,function(b){return Math.round((b[0]*256+b[1])/4)}],
    '0105':[1,function(b){return b[0]-40}],
    '0104':[1,function(b){return Math.round(b[0]*100/255)}]
  };
  function leerPid(bruto,pid){
    var P=PIDS[pid],cab='41'+pid.slice(2),M=mensajes(bruto),x=M.filter(function(m){return m.indexOf(cab)===0})[0];
    if(!x){negativa(M,'01');throw ObdError('sin_respuesta','La respuesta no corresponde a la petición.')}
    var b=bytes(x).slice(2);
    if(b.length<P[0])throw ObdError('respuesta_danada','Dato incompleto. Repite la lectura.');
    return P[1](b);
  }
  function leerVoltaje(bruto){
    var m=String(bruto||'').match(/(\d{1,2}(?:\.\d{1,2})?)\s*V/i);
    return m?parseFloat(m[1]):null;
  }
  /* ATDPN: «A6» = automático, protocolo 6. Del 6 al C son CAN. */
  function esCan(bruto){
    var m=String(bruto||'').toUpperCase().replace(/[\s>]/g,'').match(/^A?([0-9A-C])$/);
    return m&&m[1]!=='0'?parseInt(m[1],16)>=6:null;
  }

  /* ---------- semáforo MYA ---------- */
  function esNumero(n){return typeof n==='number'&&isFinite(n)}
  function semaforo(d){
    var R=[],A=[],F=[],v=d.voltaje,t=d.temperatura;
    if(esNumero(v)){
      if(v>LIM.voltajeRojo)R.push('Sobretensión: '+v+' V (más de '+LIM.voltajeRojo+' V)');
      else if(v>LIM.voltajeAmbar)A.push('Tensión alta: '+v+' V (lo normal es menos de '+LIM.voltajeAmbar+' V)');
    }else F.push('tensión');
    if(esNumero(t)){
      if(t>=LIM.temperaturaRoja)R.push('Sobrecalentamiento: '+t+' °C ('+LIM.temperaturaRoja+' °C o más)');
      else if(t>=LIM.temperaturaAmbar)A.push('Temperatura alta: '+t+' °C (aviso desde '+LIM.temperaturaAmbar+' °C)');
    }else F.push('temperatura del motor');
    return{nivel:R.length?'rojo':A.length?'ambar':F.length?'sin_datos':'verde',motivos:R.concat(A),faltan:F,
      sobretension:esNumero(v)&&v>LIM.voltajeRojo,sobrecalentamiento:esNumero(t)&&t>=LIM.temperaturaRoja};
  }
  /* El mismo semáforo, desde un paquete mya.hardware.v1 */
  function semaforoPaquete(p){
    var v=null,t=null,vAlta=null;
    (((p||{}).diagnostic||{}).measurements||[]).forEach(function(m){
      if(!m||m.value===null||m.value==='')return;
      var n=Number(m.value),u=String(m.unit||'').toLowerCase(),nom=String(m.name||'');
      if(!isFinite(n))return;
      if(u==='v'){
        if(n>LIM.voltajeRojo&&(vAlta===null||n>vAlta))vAlta=n;
        if(/bater|tensi|toma obd|volt/i.test(nom)&&(v===null||n>v))v=n;
      }
      if(/°?c$/.test(u)&&/refrig|coolant|motor/i.test(nom)&&(t===null||n>t))t=n;
    });
    var s=semaforo({voltaje:vAlta!==null?vAlta:v,temperatura:t}),ms=(p||{}).mya_safety||{};
    if(ms.critical&&s.nivel!=='rojo'){
      s.nivel='rojo';
      s.motivos=(Array.isArray(ms.reasons)&&ms.reasons.length?ms.reasons.map(String):['El móvil marcó alerta crítica']).concat(s.motivos);
    }
    return s;
  }

  /* ---------- paquete para la Super App ---------- */
  function dos(n){return('0'+n).slice(-2)}
  function isoLocal(d){
    var o=-d.getTimezoneOffset(),a=Math.abs(o);
    return d.getFullYear()+'-'+dos(d.getMonth()+1)+'-'+dos(d.getDate())+'T'+dos(d.getHours())+':'+dos(d.getMinutes())+':'+dos(d.getSeconds())+(o>=0?'+':'-')+dos(Math.floor(a/60))+':'+dos(a%60);
  }
  function huella(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return('0000000'+(h>>>0).toString(16)).slice(-8)}
  function crearPaquete(d){
    var mat=String(d.matricula||'').trim().toUpperCase(),vin=d.vin||'',l=d.lectura||{},s=semaforo(l);
    if(!mat&&!vin)throw ObdError('sin_vehiculo','Escribe la matrícula: el coche no ha dado su VIN.');
    if(!Array.isArray(d.codigos))throw ObdError('sin_lectura','Lee los códigos antes de guardar.');
    var f=d.fecha||new Date(),cap=isoLocal(f);
    var med=[['Régimen motor',l.rpm,'rpm','010C'],['Temperatura refrigerante',l.temperatura,'°C','0105'],['Carga calculada del motor',l.carga,'%','0104'],['Tensión en la toma OBD (ELM327)',l.voltaje,'V','ATRV']]
      .filter(function(m){return esNumero(m[1])})
      .map(function(m){return{name:m[0],value:m[1],unit:m[2],expected_min:null,expected_max:null,pid:m[3],ecu_reporting:null}});
    var veh={};if(mat)veh.plate=mat;if(vin)veh.vin=vin;
    return{
      schema:'mya.hardware.v1',
      session:{id:'hw-'+cap.slice(0,19).replace(/[-:]/g,'')+'-'+huella(JSON.stringify([cap,f.getTime(),mat,vin,d.codigos,med])),phase:'live_obd',captured_at:cap,operator_name:d.tecnico||''},
      source:{brand:'ELM327',device:d.equipo||'MyaApp OBD Wi-Fi',interface:'Wi-Fi 192.168.0.10:35000',transport:d.transporte||'elm327_tcp',report_type:'OBD',parser_version:'mya-obd-1.0.0',text_source:'live'},
      vehicle:veh,
      diagnostic:{dtcs:d.codigos.map(function(c){return{code:c,description_raw:'',status_raw:'Modo 03 (confirmado)',status:'presente',ecu_reporting:'OBD genérico (modo 03)'}}),measurements:med},
      mya_safety:{critical:s.nivel==='rojo',level:s.nivel,reasons:s.motivos,missing:s.faltan},
      evidence:{photos:[]},
      validation:{vin_match:'pending',source_integrity:'ok',technician_review:'pending',warnings:s.faltan.length?['Sin dato de '+s.faltan.join(' ni de ')]:[]},
      interpretation:null
    };
  }
  return{version:'1.0.0',LIM:LIM,leerDtc:leerDtc,borradoAceptado:borradoAceptado,leerVin:leerVin,leerPid:leerPid,leerVoltaje:leerVoltaje,esCan:esCan,lineas:lineas,semaforo:semaforo,semaforoPaquete:semaforoPaquete,crearPaquete:crearPaquete};
});
