//! Localized brush sculpting kernels with smooth radial falloff.
const MAX_VERTICES: usize = 200_000;
const MAX_INDICES: usize = 600_000;

pub const INFLATE:u32=1;
pub const SMOOTH:u32=2;
pub const FLATTEN:u32=3;
pub const NOISE:u32=4;
pub const GRAB:u32=5;
pub const PINCH:u32=6;
pub const TWIST:u32=7;

pub fn sculpt(
    positions:&mut [f32],indices:&[u32],mode:u32,strength:f32,radius:f32,
    center:[f32;3],seed:f32
)->Result<(),i32>{
    if positions.is_empty()||positions.len()%3!=0||positions.len()/3>MAX_VERTICES
        ||indices.len()%3!=0||indices.len()>MAX_INDICES{return Err(-2)}
    if mode<INFLATE||mode>TWIST{return Err(-5)}
    if !strength.is_finite()||strength.abs()>4.0||!radius.is_finite()||radius<=0.0||radius>1.0e6
        ||!seed.is_finite()||center.iter().any(|v|!v.is_finite())
        ||positions.iter().any(|v|!v.is_finite()){return Err(-3)}
    let count=positions.len()/3;
    if indices.iter().any(|&i|i as usize>=count){return Err(-4)}
    let original=positions.to_vec();
    let mut adjacency:Vec<Vec<usize>>=if mode==SMOOTH{(0..count).map(|_|Vec::new()).collect()}else{Vec::new()};
    if mode==SMOOTH{
        for tri in indices.chunks_exact(3){
            let (a,b,c)=(tri[0] as usize,tri[1] as usize,tri[2] as usize);
            adjacency[a].extend([b,c]);adjacency[b].extend([a,c]);adjacency[c].extend([a,b]);
        }
        for neighbors in &mut adjacency{neighbors.sort_unstable();neighbors.dedup();}
    }
    for id in 0..count{
        let at=id*3;
        let x=original[at];let y=original[at+1];let z=original[at+2];
        let dx=x-center[0];let dy=y-center[1];let dz=z-center[2];
        let distance=(dx*dx+dy*dy+dz*dz).sqrt();
        if distance>=radius{continue}
        let t=(1.0-distance/radius).clamp(0.0,1.0);
        let falloff=t*t*(3.0-2.0*t);
        let amount=strength*falloff;
        match mode{
            INFLATE=>{
                let length=distance.max(1.0e-8);
                positions[at]=x+dx/length*amount;
                positions[at+1]=y+dy/length*amount;
                positions[at+2]=z+dz/length*amount;
            }
            SMOOTH=>{
                let neighbors=&adjacency[id];
                if neighbors.is_empty(){continue}
                let mut average=[0.0f32;3];
                for &n in neighbors{for axis in 0..3{average[axis]+=original[n*3+axis]}}
                for axis in 0..3{average[axis]/=neighbors.len() as f32;positions[at+axis]=original[at+axis]+(average[axis]-original[at+axis])*amount;}
            }
            FLATTEN=>positions[at+1]=y+(center[1]-y)*amount,
            NOISE=>{
                let n=id as f32+seed;
                let q=(n*12.9898).sin()*43758.5453;
                positions[at]=x+((q-q.floor())*2.0-1.0)*amount;
                positions[at+1]=y+(n*78.233).sin()*amount;
                positions[at+2]=z+(n*31.71).cos()*amount;
            }
            GRAB=>positions[at+1]=y+amount,
            PINCH=>{
                positions[at]=x-dx*amount;
                positions[at+1]=y-dy*amount;
                positions[at+2]=z-dz*amount;
            }
            TWIST=>{
                let angle=amount;
                let (s,c)=angle.sin_cos();
                positions[at]=center[0]+dx*c-dz*s;
                positions[at+2]=center[2]+dx*s+dz*c;
            }
            _=>unreachable!()
        }
    }
    if positions.iter().any(|v|!v.is_finite()){return Err(-6)}
    Ok(())
}

#[cfg(test)]
mod tests{
    use super::*;
    #[test]
    fn brush_falloff_leaves_vertices_outside_radius_unchanged(){
        let mut p=[0.0f32,0.0,0.0, 3.0,0.0,0.0];
        sculpt(&mut p,&[0,1,0],GRAB,1.0,1.0,[0.0,0.0,0.0],0.0).unwrap();
        assert!(p[1]>0.99);
        assert_eq!(p[4],0.0);
    }
    #[test]
    fn inflate_and_pinch_move_along_radial_direction(){
        let mut inflate=[0.5f32,0.0,0.0];
        sculpt(&mut inflate,&[0,0,0],INFLATE,0.5,1.0,[0.0,0.0,0.0],0.0).unwrap();
        assert!(inflate[0]>0.5);
        let mut pinch=[0.5f32,0.0,0.0];
        sculpt(&mut pinch,&[0,0,0],PINCH,0.5,1.0,[0.0,0.0,0.0],0.0).unwrap();
        assert!(pinch[0]<0.5);
    }
    #[test]
    fn smooth_brush_only_moves_vertices_inside_the_brush(){
        let mut p=[0.0f32,0.0,0.0, 2.0,0.0,0.0, 0.0,2.0,0.0, 4.0,4.0,0.0];
        sculpt(&mut p,&[0,1,2],SMOOTH,0.5,2.0,[0.0,0.0,0.0],0.0).unwrap();
        assert!(p[0]>0.0);
        assert_eq!(p[9],4.0);
    }
    #[test]
    fn rejects_invalid_brush_parameters(){
        let mut p=[0.0f32,0.0,0.0];
        assert_eq!(sculpt(&mut p,&[0,0,0],GRAB,1.0,0.0,[0.0;3],0.0),Err(-3));
        assert_eq!(sculpt(&mut p,&[0,0,0],99,1.0,1.0,[0.0;3],0.0),Err(-5));
    }
}
