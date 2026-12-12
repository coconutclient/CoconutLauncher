use serde::{Deserialize, Serialize};
use std::time::{Duration, Instant};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[napi_derive::napi(object)]
pub struct ServerPingResult {
    pub address: String,
    pub online: bool,
    pub players_online: u32,
    pub players_max: u32,
    pub ping_ms: u32,
    pub motd: Option<String>,
    pub favicon_base64: Option<String>,
}

#[derive(Debug, Deserialize)]
struct SlpResponse {
    players: Option<SlpPlayers>,
    favicon: Option<String>,
}

#[derive(Debug, Deserialize)]
struct SlpPlayers {
    max: u32,
    online: u32,
}

pub fn encode_varint(mut value: i32) -> Vec<u8> {
    let mut out = Vec::new();
    let mut val = value as u32;
    loop {
        if (val & !0x7F) == 0 {
            out.push(val as u8);
            break;
        }
        out.push(((val & 0x7F) | 0x80) as u8);
        val >>= 7;
    }
    let _ = &mut value;
    out
}

async fn read_varint(stream: &mut TcpStream) -> std::io::Result<i32> {
    let mut num_read = 0;
    let mut result = 0i32;
    loop {
        let read = stream.read_u8().await?;
        let value = (read & 0x7F) as i32;
        result |= value << (7 * num_read);
        num_read += 1;
        if num_read > 5 {
            return Err(std::io::Error::new(
                std::io::ErrorKind::InvalidData,
                "VarInt too big",
            ));
        }
        if (read & 0x80) == 0 {
            break;
        }
    }
    Ok(result)
}

pub async fn ping_minecraft_server(address: String) -> ServerPingResult {
    let (host, port) = if let Some((h, p)) = address.split_once(':') {
        (h.to_string(), p.parse::<u16>().unwrap_or(25565))
    } else {
        (address.clone(), 25565)
    };

    let target = format!("{host}:{port}");
    let start = Instant::now();

    let Ok(Ok(mut stream)) =
        tokio::time::timeout(Duration::from_secs(3), TcpStream::connect(&target)).await
    else {
        return offline_result(address);
    };

    // Handshake packet (ID 0x00, protocol 767, host, port, next state = 1)
    let mut payload = Vec::new();
    payload.push(0x00);
    payload.extend(encode_varint(767));
    payload.extend(encode_varint(host.len() as i32));
    payload.extend(host.as_bytes());
    payload.extend(&port.to_be_bytes());
    payload.extend(encode_varint(1));

    let mut packet = encode_varint(payload.len() as i32);
    packet.extend(payload);

    // Status Request packet (len=1, id=0x00)
    packet.push(0x01);
    packet.push(0x00);

    if stream.write_all(&packet).await.is_err() {
        return offline_result(address);
    }

    let Ok(Ok(_pkt_len)) = tokio::time::timeout(Duration::from_secs(3), read_varint(&mut stream)).await else {
        return offline_result(address);
    };
    let Ok(Ok(pkt_id)) = tokio::time::timeout(Duration::from_secs(3), read_varint(&mut stream)).await else {
        return offline_result(address);
    };
    if pkt_id != 0x00 {
        return offline_result(address);
    }

    let Ok(Ok(json_len)) = tokio::time::timeout(Duration::from_secs(3), read_varint(&mut stream)).await else {
        return offline_result(address);
    };
    if json_len <= 0 || json_len > 1_048_576 {
        return offline_result(address);
    }

    let mut buf = vec![0u8; json_len as usize];
    if tokio::time::timeout(Duration::from_secs(3), stream.read_exact(&mut buf))
        .await
        .is_err()
    {
        return offline_result(address);
    }

    let ping_ms = start.elapsed().as_millis() as u32;
    let parsed: SlpResponse = match serde_json::from_slice(&buf) {
        Ok(p) => p,
        Err(_) => return offline_result(address),
    };

    ServerPingResult {
        address,
        online: true,
        players_online: parsed.players.as_ref().map(|p| p.online).unwrap_or(0),
        players_max: parsed.players.as_ref().map(|p| p.max).unwrap_or(0),
        ping_ms,
        motd: None,
        favicon_base64: parsed.favicon,
    }
}

fn offline_result(address: String) -> ServerPingResult {
    ServerPingResult {
        address,
        online: false,
        players_online: 0,
        players_max: 0,
        ping_ms: 0,
        motd: None,
        favicon_base64: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_varint_correctly() {
        assert_eq!(encode_varint(0), vec![0x00]);
        assert_eq!(encode_varint(127), vec![0x7f]);
        assert_eq!(encode_varint(128), vec![0x80, 0x01]);
        assert_eq!(encode_varint(767), vec![0xff, 0x05]);
    }
}
