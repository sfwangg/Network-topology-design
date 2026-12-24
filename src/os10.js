// Dell SmartFabric OS10. A tech-support dump contains both running and
// startup configurations, plus copies of version fields from remote peers.
function isOS10Config(t){
 // The drag preview only reads the first 16 KiB, before the configuration.
 if(/^Dell SmartFabric OS10\b/im.test(t)&&/\bshow tech-support\b/i.test(t))return true;
 return /^(?:! *Version 10\.|vlt-domain \d+|interface mgmt\d+\/\d+\/\d+|interface breakout \d+\/\d+\/\d+ map |(?:[ \t]*-{5,}|[\w.-]+#)\s*show running-configuration\b)/im.test(t)&&
  /^interface (?:ethernet|mgmt|port-channel|vlan)\s*\d/im.test(t);
}
function isOS10Neighbors(t){
 return /Loc PortID\s+Rem Host Name\s+Rem Port Id\s+Rem Chassis Id/i.test(t)||
  (/^Remote Chassis ID:/im.test(t)&&/^Local Port ID:/im.test(t));
}
function os10Sections(t){
 const sections=new Map();
 const headings=[...t.matchAll(/^[ \t]*-{5,}[ \t]+(show [^\n]+?)[ \t]+-{5,}[ \t]*$/gim)];
 for(const [i,m] of headings.entries()){
  sections.set(m[1].toLowerCase(),t.slice(m.index+m[0].length,headings[i+1]?.index));
 }
 return sections;
}
function os10Port(name){
 const m=normPort(name).match(/^(eth|mgmt|management|po|vlan|loopback)(\d+(?:\/\d+)*(?::\d+)?(?:\.\d+)?)$/);
 return m?({eth:'Eth',mgmt:'mgmt',management:'mgmt',po:'Port-channel',vlan:'Vlan',loopback:'Loopback'}[m[1]]+m[2]):'';
}
function os10Route(line){
 const m=line.match(/^ip route\s+([\d.]+\/\d+)\s+([\d.]+)(?:\s|$)/i);
 if(!m||ip2n(m[2])==null)return null;
 const dst=parseIP(m[1]);
 return dst&&!dst.bad?{dst:dst.text,gw:m[2],ifn:'',note:''}:null;
}
function os10Status(sections){
 const ports=new Map();
 let port='';
 for(const line of (sections.get('show interface')||'').split('\n')){
  const m=line.match(/^(\S+ \d[\d/:.]*) is (.+?), line protocol is (\w+)/i);
  if(m){
   port=os10Port(m[1]);
   if(port)ports.set(port,{state:m[3].toLowerCase()});
  }
  const speed=line.match(/^LineSpeed ([\d.]+[GM])\b/i);
  if(port&&speed&&ports.get(port).state==='up')ports.get(port).speed=speed[1];
 }
 for(const line of (sections.get('show interface status')||'').split('\n')){
  const m=line.match(/^\s*(Eth\s*\d[\d/:.]*).*?\s+(up|down)\s+([\d.]+[GM]?)\s+/i);
  if(m)ports.set(os10Port(m[1]),{state:m[2].toLowerCase(),speed:m[3]==='0'?'':m[3]});
 }
 for(const p of ports.values())if(p.speed==='1000M')p.speed='1G';
 return ports;
}
function os10Vlt(config,sections){
 const status=sections.get('show vlt all')||'';
 const domain=config.match(/^vlt-domain +(\d+)/im)?.[1];
 if(!domain||status.match(/^Domain ID\s*:\s*(\d+)/im)?.[1]!==domain)return null;
 const role=status.match(/^Role\s*:\s*(primary|secondary)\b/im)?.[1].toLowerCase();
 const local=status.match(/^Local System MAC address\s*:\s*([\da-f:]+)/im)?.[1].toLowerCase();
 const peer=status.match(/^\s*\d+\s+([\da-f:]{17})\s+(?:up|down)\b/im)?.[1].toLowerCase();
 if(!role||!isMac(local)||!isMac(peer)||local===peer)return null;
 return {domain,role,local,peer};
}
function os10DiscoveryPorts(config,ifs){
 const members=new Set();
 for(const m of config.matchAll(/^\s*discovery-interface\s+(.+)$/gim)){
  for(const part of m[1].split(',')){
   const range=part.trim().match(/^(?:ethernet\s*)?(\d+\/\d+\/)(\d+)(?:-(?:ethernet)?(?:(\d+\/\d+\/))?(\d+))?$/i);
   if(!range||(range[3]&&range[3]!==range[1]))continue;
   const prefix='Eth'+range[1];
   for(const {n} of ifs){
    const id=n.startsWith(prefix)?Number(n.slice(prefix.length)):NaN;
    if(id>=+range[2]&&id<=+(range[4]||range[2]))members.add(n);
   }
  }
 }
 return members;
}
function parseOS10(t,file,neighbors){
 const sections=os10Sections(t);
 const config=sections.size?sections.get('show running-configuration'):t;
 if(!config)return {err:'Dell OS10 診斷檔缺少 show running-configuration，請提供執行中的設定。'};
 const [d]=parseSwitchConfig(config,file,true);
 if(!d)return [];
 const version=sections.get('show version')||'';
 const model=version.match(/^System Type:\s*([\w.-]+)/im)?.[1];
 const ver=version.match(/^OS Version:\s*([\w.-]+)/im)?.[1]||config.match(/^! *Version +([\w.-]+)/im)?.[1];
 const vlt=os10Vlt(config,sections),members=os10DiscoveryPorts(config,d.ifs);
 const status=os10Status(sections);
 for(const i of d.ifs){
  const p=status.get(i.n);
  if(p)i.note=[i.note,p.state,p.speed].filter(Boolean).join(' · ');
  if(members.has(i.n))i.vlan=[i.vlan,'VLTi'].filter(Boolean).join(' · ');
  if(i.n.startsWith('mgmt'))i.vlan='Management';
 }
 const note=['Dell SmartFabric OS10',/^iscsi enable\s*$/im.test(config)?'iSCSI 已啟用':'',
  vlt?'VLT Domain '+vlt.domain+' · '+vlt.role:''].filter(Boolean).join(' · ');
 const nb=neighbors||os10Neighbors(t,sections,status);
 if(nb.rows.length)d.neighbors=nb;
 return [{...d,vendor:'os10',ntype:'sw',name:d.host||file||'Dell OS10',model:model?CUSTOM_MODEL+'Dell '+model:'',
  ver:ver?'OS10 '+ver:'',note,vlt}];
}

// Prefer the full name in detail over a truncated table cell. Do not collapse
// the NIC and host announcements on one local port until the preview filter.
function os10Neighbors(t,sections=os10Sections(t),status=os10Status(sections)){
 const config=sections.size?sections.get('show running-configuration')||'':t;
 let host=config.match(/^hostname +(\S+)/im)?.[1]||t.match(/^([\w.-]+)#\s*show tech-support\b/im)?.[1]||'';
 const rows=new Map(),hosts=new Set();
 const remotePort=value=>/^(ethernet|mgmt)\d+\//i.test(value)?os10Port(value)||value:value;
 let table=false,detail=null;
 function add(r){
  if(!r?.lport||!r.rport||!r.chassis)return;
  r.name=r.name||r.chassis;
  r.peer=true;
  if(r.host)hosts.add(r.host);
  const speed=status.get(r.lport)?.speed;
  if(speed)r.speed=speed;
  const key=[r.host,r.lport,normPort(r.rport),r.chassis].join('|').toLowerCase();
  if(r===detail||!rows.has(key))rows.set(key,r);
 }
 const lines=sections.size?[sections.get('show lldp neighbors'),sections.get('show lldp neighbors detail')].join('\n\n'):t;
 for(const raw of lines.split('\n')){
  const line=raw.trim();
  const prompt=line.match(/^([\w.-]+)#\s*show lldp neighbors\b/i);
  if(prompt){add(detail);detail=null;table=false;host=prompt[1];continue}
  if(/^Loc PortID\s+Rem Host Name/i.test(line)){table=true;continue}
  if(!line)table=false;
  if(table){
   const m=line.match(/^((?:ethernet|eth|mgmt)\s*[\d/:.]+)\s+(.+?)\s+(\S+)\s+(\S+)$/i);
   if(m)add({host,lport:os10Port(m[1]),name:m[2],rport:remotePort(m[3]),chassis:m[4]});
  }
  const m=line.match(/^(Remote Chassis ID|Remote Port ID|Local Port ID|Remote System Name|Remote System Desc|Enabled System Capabilities|Remote Port Description):\s*(.+)$/i);
  if(!m)continue;
  const field=m[1].toLowerCase(),value=m[2];
  if(field==='remote chassis id'){add(detail);detail={host,chassis:value};continue}
  if(!detail)continue;
  if(field==='local port id')detail.lport=os10Port(value);
  if(field==='remote port id')detail.rport=remotePort(value);
  if(field==='remote system name')detail.name=value;
  if(field==='remote system desc')detail.platform=value;
  if(field==='enabled system capabilities')detail.cap=value;
  if(field==='remote port description')detail.desc=value;
 }
 add(detail);
 return {rows:[...rows.values()],hosts:[...hosts],incomplete:0};
}
