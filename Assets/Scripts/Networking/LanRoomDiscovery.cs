using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Sockets;
using System.Text;
using HideAndSeek.Networking;
using Mirror;
using UnityEngine;

namespace HideAndSeek.Networking
{
    [DisallowMultipleComponent]
    public sealed class LanRoomDiscovery : MonoBehaviour
    {
        private const int DiscoveryPort = 47778;
        private const string QueryPacket = "HIDESEEK_DISCOVER_V1";
        private const string ResponsePrefix = "HIDESEEK_ROOM_V1";

        [SerializeField, Min(0.5f)] private float broadcastInterval = 2f;
        [SerializeField, Min(2f)] private float roomExpirySeconds = 7f;

        private readonly Dictionary<string, DiscoveredLanRoom> rooms =
            new Dictionary<string, DiscoveredLanRoom>();

        private UdpClient udpClient;
        private float nextBroadcastTime;
#if UNITY_ANDROID && !UNITY_EDITOR
        private AndroidJavaObject multicastLock;
#endif

        public static event Action<DiscoveredLanRoom> RoomDiscovered;
        public static event Action RoomsChanged;

        public IReadOnlyCollection<DiscoveredLanRoom> Rooms => rooms.Values;

        private void OnEnable()
        {
            AcquireMulticastLock();
            OpenSocket();
        }

        private void Update()
        {
            if (udpClient == null) return;

            ReceivePackets();
            if (Time.unscaledTime >= nextBroadcastTime)
            {
                BroadcastQuery();
                nextBroadcastTime = Time.unscaledTime + broadcastInterval;
            }

            RemoveExpiredRooms();
        }

        private void OnApplicationPause(bool paused)
        {
            if (!isActiveAndEnabled) return;

            if (paused)
            {
                CloseSocket();
                ReleaseMulticastLock();
                ClearDiscoveredRooms();
                return;
            }

            AcquireMulticastLock();
            OpenSocket();
            nextBroadcastTime = 0f;
        }

        private void OnDisable()
        {
            CloseSocket();
            ReleaseMulticastLock();
        }

        private void OnDestroy()
        {
            CloseSocket();
            ReleaseMulticastLock();
        }

        private void AcquireMulticastLock()
        {
#if UNITY_ANDROID && !UNITY_EDITOR
            if (multicastLock != null) return;

            try
            {
                using (AndroidJavaClass unityPlayer =
                    new AndroidJavaClass("com.unity3d.player.UnityPlayer"))
                using (AndroidJavaObject activity =
                    unityPlayer.GetStatic<AndroidJavaObject>("currentActivity"))
                using (AndroidJavaObject wifiManager =
                    activity.Call<AndroidJavaObject>("getSystemService", "wifi"))
                {
                    multicastLock = wifiManager.Call<AndroidJavaObject>(
                        "createMulticastLock", "HideAndSeekLanDiscovery");
                    multicastLock.Call("setReferenceCounted", false);
                    multicastLock.Call("acquire");
                }
            }
            catch (Exception exception)
            {
                Debug.LogWarning(
                    "Не удалось включить приём LAN broadcast на Android: " + exception.Message,
                    this);
                ReleaseMulticastLock();
            }
#endif
        }

        private void ReleaseMulticastLock()
        {
#if UNITY_ANDROID && !UNITY_EDITOR
            if (multicastLock == null) return;

            try
            {
                if (multicastLock.Call<bool>("isHeld"))
                    multicastLock.Call("release");
            }
            catch (Exception exception)
            {
                Debug.LogWarning(
                    "Не удалось освободить Android MulticastLock: " + exception.Message,
                    this);
            }
            finally
            {
                multicastLock.Dispose();
                multicastLock = null;
            }
#endif
        }

        private void OpenSocket()
        {
            if (udpClient != null) return;

            try
            {
                udpClient = new UdpClient();
                udpClient.EnableBroadcast = true;
                udpClient.Client.SetSocketOption(
                    SocketOptionLevel.Socket,
                    SocketOptionName.ReuseAddress,
                    true);
                udpClient.Client.Blocking = false;
                udpClient.Client.Bind(new IPEndPoint(IPAddress.Any, DiscoveryPort));
                nextBroadcastTime = 0f;
            }
            catch (SocketException exception)
            {
                Debug.LogWarning($"LAN discovery недоступен: {exception.Message}", this);
                CloseSocket();
            }
        }

        private void CloseSocket()
        {
            if (udpClient == null) return;
            udpClient.Close();
            udpClient = null;
        }

        private void BroadcastQuery()
        {
            if (udpClient == null) return;

            byte[] packet = Encoding.UTF8.GetBytes(QueryPacket);
            try
            {
                udpClient.Send(packet, packet.Length,
                    new IPEndPoint(IPAddress.Broadcast, DiscoveryPort));
            }
            catch (SocketException exception)
            {
                Debug.LogWarning($"Не удалось отправить LAN-запрос: {exception.Message}", this);
            }
        }

        private void ReceivePackets()
        {
            while (udpClient != null && udpClient.Available > 0)
            {
                IPEndPoint remote = new IPEndPoint(IPAddress.Any, 0);
                try
                {
                    byte[] packet = udpClient.Receive(ref remote);
                    string message = Encoding.UTF8.GetString(packet);
                    if (message == QueryPacket)
                    {
                        if (NetworkServer.active) SendRoomResponse(remote);
                        continue;
                    }

                    if (!NetworkServer.active)
                        HandleRoomResponse(message, remote.Address.ToString());
                }
                catch (SocketException exception)
                {
                    if (exception.SocketErrorCode != SocketError.WouldBlock &&
                        exception.SocketErrorCode != SocketError.IOPending)
                        Debug.LogWarning($"Ошибка LAN discovery: {exception.Message}", this);
                    break;
                }
            }
        }

        private void SendRoomResponse(IPEndPoint remote)
        {
            string roomName = PlayerPrefs.GetString("lan_room_name", "Комната Прятки 3D");
            roomName = string.IsNullOrWhiteSpace(roomName)
                ? "Комната Прятки 3D"
                : roomName.Trim();
            roomName = roomName.Replace("|", " ").Replace("\r", " ").Replace("\n", " ");
            if (roomName.Length > 24) roomName = roomName.Substring(0, 24);

            int players = NetworkServer.connections.Count;
            int maximumPlayers = NetworkManager.singleton != null
                ? NetworkManager.singleton.maxConnections
                : 8;

            string response = $"{ResponsePrefix}|{roomName}|{players}|{maximumPlayers}";
            byte[] packet = Encoding.UTF8.GetBytes(response);
            try
            {
                udpClient.Send(packet, packet.Length, remote);
            }
            catch (SocketException exception)
            {
                Debug.LogWarning($"Не удалось ответить на LAN-запрос: {exception.Message}", this);
            }
        }

        private void HandleRoomResponse(string message, string address)
        {
            string[] parts = message.Split('|');
            if (parts.Length != 4 || parts[0] != ResponsePrefix) return;
            if (!int.TryParse(parts[2], out int players) ||
                !int.TryParse(parts[3], out int maximumPlayers)) return;
            if (maximumPlayers < 2 || maximumPlayers > 8 ||
                players < 0 || players > maximumPlayers) return;

            DiscoveredLanRoom room = new DiscoveredLanRoom(
                address,
                parts[1],
                players,
                maximumPlayers,
                Time.unscaledTime);

            rooms[address] = room;
            RoomDiscovered?.Invoke(room);
            RoomsChanged?.Invoke();
        }

        private void ClearDiscoveredRooms()
        {
            if (rooms.Count == 0) return;
            rooms.Clear();
            RoomsChanged?.Invoke();
        }

        private void RemoveExpiredRooms()
        {
            List<string> expired = null;
            foreach (KeyValuePair<string, DiscoveredLanRoom> entry in rooms)
            {
                if (Time.unscaledTime - entry.Value.LastSeen > roomExpirySeconds)
                {
                    if (expired == null) expired = new List<string>();
                    expired.Add(entry.Key);
                }
            }

            if (expired == null) return;
            foreach (string address in expired) rooms.Remove(address);
            RoomsChanged?.Invoke();
        }
    }

    public readonly struct DiscoveredLanRoom
    {
        public readonly string Address;
        public readonly string RoomName;
        public readonly int PlayerCount;
        public readonly int MaximumPlayers;
        public readonly float LastSeen;

        public DiscoveredLanRoom(
            string address,
            string roomName,
            int playerCount,
            int maximumPlayers,
            float lastSeen)
        {
            Address = address;
            RoomName = roomName;
            PlayerCount = playerCount;
            MaximumPlayers = maximumPlayers;
            LastSeen = lastSeen;
        }
    }
}