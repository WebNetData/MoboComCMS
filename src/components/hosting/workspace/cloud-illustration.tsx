import { useId } from 'react'
import s from './cloud-overview.module.css'

/** Decorative network illustration. Service status is shown separately in the inventory. */
export default function CloudIllustration() {
  const id = useId()
  const fill = (name: string) => `url(#${id}-${name})`
  return <svg className={s.heroArt} viewBox="0 0 530 280" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={id + '-face'} x1="0" x2="1" y1="0" y2="1">
        <stop stopColor="#468fff"/><stop offset="1" stopColor="#133b9f"/>
      </linearGradient>
      <linearGradient id={id + '-cap'} x1="0" x2="1" y2="1">
        <stop stopColor="#daffff"/><stop offset=".55" stopColor="#72cfff"/><stop offset="1" stopColor="#438cff"/>
      </linearGradient>
      <linearGradient id={id + '-cloud'} x2=".2" y2="1">
        <stop stopColor="white"/><stop offset="1" stopColor="#91ebff"/>
      </linearGradient>
      <radialGradient id={id + '-glow'}>
        <stop stopColor="#3cfbff" stopOpacity=".74"/><stop offset="1" stopColor="#358aff" stopOpacity="0"/>
      </radialGradient>
      <pattern id={id + '-grid'} width="64" height="32" patternUnits="userSpaceOnUse">
        <path d="M0 16 32 0 64 16 32 32Z" fill="none" stroke="#90cfff" strokeWidth=".7" opacity=".24"/>
        <circle cx="32" cy="0" r="1.5" fill="#92d7ff" opacity=".6"/>
      </pattern>
      <g id={id + '-tier'} strokeLinejoin="round">
        <path d="M-65 0 0 32 65 0V18L0 51-65 18Z" fill="#071f72" stroke="#4aa5ff"/>
        <path d="M-62 15 0 46 62 15" fill="none" stroke="#53f9ff" strokeWidth="2"/>
        <path d="M-65 0 0 32V48L-65 16Z" fill={fill('face')} stroke="#96dcff"/>
        <path d="M0 32 65 0V16L0 48Z" fill="#2445a7" stroke="#568aff"/>
        <path d="M-65 0 0-32 65 0 0 32Z" fill={fill('cap')} stroke="#baf4ff"/>
        <g transform="skewY(26.5)">
          <rect x="-58" y="37" width="36" height="5" rx="2.5" fill="#123589"/>
          <path d="M-55 39.5h15" stroke="#71fff6" strokeWidth="1.7" strokeLinecap="round"/>
          <circle cx="-14" cy="40" r="2" fill="#8effda"/><circle cx="-8" cy="40" r="2" fill="#fbda7b"/>
        </g>
        <path d="M10 35 54 13" stroke="#142976" strokeWidth="6" strokeDasharray="2 2"/>
      </g>
      <g id={id + '-cluster'}>
        <ellipse rx="119" ry="64" cy="29" fill={fill('glow')}/>
        <path d="M-89 29 0-14 89 29 0 74Z" fill="#0c3591" stroke="#63eaff"/>
        <path d="M-79 29 0-9 79 29 0 68Z" fill="#307af3" stroke="#64cbff"/>
        {[0, -23, -46].map(y => <use key={y} href={'#' + id + '-tier'} y={y}/>)}
        <path d="M-38-46 0-65 38-46 0-27Z" fill="#428ef2" stroke="#c7ffff"/>
        <path d="M-20-46 0-56 20-46 0-36Z" fill="#b9ffff"/>
      </g>
    </defs>
    <path d="M0 0H530V280H0Z" fill={fill('grid')}/>
    <g fill="none" stroke="#67d5ff" strokeWidth="1.3">
      <path d="M0 205 92 159 241 232 399 153 526 216M44 277 151 224 87 192 222 125M308 270 428 210 361 177 496 109"/>
      <path d="M6 97 117 152 240 91 399 170 521 109" strokeDasharray="4 5"/>
    </g>
    {[[44,277],[87,192],[428,210],[496,109],[151,224],[117,152],[361,177],[240,91]].map(([x,y]) =>
      <g key={x}><circle cx={x} cy={y} r="9" fill={fill('glow')}/><circle cx={x} cy={y} r="2.4" fill="white"/></g>)}
    <use href={'#' + id + '-cluster'} transform="translate(104 113) scale(.67)"/>
    <use href={'#' + id + '-cluster'} transform="translate(401 106) scale(.65)"/>
    <use href={'#' + id + '-cluster'} transform="translate(250 190) scale(1.13)"/>
    <path d="M250 74V139" stroke="#a9ffff" strokeWidth="2" strokeDasharray="3 5"/>
    <g className={s.floatCloud}>
      <ellipse cx="250" cy="69" rx="110" ry="75" fill={fill('glow')}/>
      <path d="M221 84a19 19 0 0 1-2-38 31 31 0 0 1 60 4 17 17 0 0 1 0 34Z" fill="#4a8afa" transform="translate(0 6)"/>
      <path d="M221 84a19 19 0 0 1-2-38 31 31 0 0 1 60 4 17 17 0 0 1 0 34Z" fill={fill('cloud')} stroke="#fff" strokeWidth="2"/>
      <path d="m239 59 11-11 11 11m-11-9v20" fill="none" stroke="#2375d6" strokeLinecap="round" strokeLinejoin="round" strokeWidth="5"/>
    </g>
  </svg>
}
