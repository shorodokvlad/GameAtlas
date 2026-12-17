// SPDX-License-Identifier: AGPL-3.0-only
using System;
using System.IO;
using System.Text;
using System.Collections.Generic;
using System.Security.Cryptography;
using UnityEngine;
using UnityEditor;
using UnityEngine.SceneManagement;
using Object = UnityEngine.Object;

namespace GameAtlas.Editor
{
    [InitializeOnLoad]
    [Unity.Scripting.LifecycleManagement.NoAutoStaticsCleanup]
    public static class Bridge
    {
        const string Key = "GameAtlas.Live";
        const string Menu = "Tools/GameAtlas/Live connection";
        static readonly string Session = Guid.NewGuid().ToString("N");
        static string directory, lastRequest = "", response = "";
        static bool dirty = true;
        static double poll, heartbeat, nextScan;
        static int revision, fieldCount;

        [Serializable] class Request { public string session = "", id = "", path = ""; public int node = -1, revision = -1; }
        [Serializable] class Pulse { public string session, id, response; public int revision; }
        [Serializable] class Snapshot
        {
            public string session = Session, version = Application.unityVersion, selected = "";
            public int revision, scenes, issues;
            public bool truncated;
            public List<Node> nodes = new List<Node>();
            public Part scriptable;
        }
        [Serializable] class Node
        {
            public string name, scene;
            public bool active;
            public int parent, id;
            public List<Part> components = new List<Part>();
        }
        [Serializable] class Part
        {
            public string type;
            public bool missing, truncated;
            public List<Field> fields = new List<Field>();
        }
        [Serializable] class Field { public string name, value; public bool broken; }

        static readonly List<GameObject> Objects = new List<GameObject>();
        static Bridge()
        {
            EditorApplication.update += Tick;
            EditorApplication.hierarchyChanged += Mark;
            EditorApplication.projectChanged += Mark;
            Selection.selectionChanged += Mark;
            ObjectChangeEvents.changesPublished += Changed;
            EditorApplication.quitting += Stop;
        }
        static void Changed(ref ObjectChangeEventStream stream) => Mark();
        static void Mark() => dirty = true;
        [MenuItem(Menu)]
        public static void Toggle()
        {
            if (SessionState.GetBool(Key, false)) Stop();
            else { SessionState.SetBool(Key, true); dirty = true; poll = heartbeat = nextScan = 0; }
        }
        [MenuItem(Menu, true)]
        static bool Check() { UnityEditor.Menu.SetChecked(Menu, SessionState.GetBool(Key, false)); return true; }

        static void Stop()
        {
            Playtest.Clear();
            SessionState.SetBool(Key, false);
            Objects.Clear();
            if (directory == null) return;
            foreach (var name in new[] {"pulse", "snapshot", "request", "playtest"})
                try { File.Delete(Path.Combine(directory, name + ".json")); } catch (IOException) {}
        }

        static string DirectoryPath()
        {
            var root = Path.GetFullPath(Path.Combine(Application.dataPath, "..")).TrimEnd('/');
            using (var hash = SHA256.Create())
            {
                var id = BitConverter.ToString(hash.ComputeHash(Encoding.UTF8.GetBytes(root))).Replace("-", "").ToLowerInvariant();
                return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
                    "Library", "Application Support", "dev.gameatlas.desktop", "bridge", id);
            }
        }
        static void Write(string name, object value)
        {
            var path = Path.Combine(directory, name + ".json");
            var temp = path + ".tmp";
            File.WriteAllText(temp, JsonUtility.ToJson(value), new UTF8Encoding(false));
            if (File.Exists(path)) File.Replace(temp, path, null);
            else File.Move(temp, path);
        }

        static void Tick()
        {
            var now = EditorApplication.timeSinceStartup;
            if (now < poll) return;
            poll = now + .35;
            if (!SessionState.GetBool(Key, false) || EditorApplication.isCompiling || EditorApplication.isUpdating) return;
            try
            {
                if (directory == null) { directory = DirectoryPath(); Directory.CreateDirectory(directory); }
                Receive();
                var recording = Playtest.Poll(Session);
                if (recording != null) Write("playtest", recording);
                if (dirty && now >= nextScan)
                {
                    Write("snapshot", Capture());
                    dirty = false;
                    nextScan = now + 1.5;
                    heartbeat = 0;
                }
                if (now >= heartbeat)
                {
                    Write("pulse", new Pulse { session = Session, revision = revision, id = lastRequest, response = response });
                    heartbeat = now + 2;
                }
            }
            catch (Exception e)
            {
                Stop();
                Debug.LogWarning("GameAtlas paused. " + e.Message);
            }
        }

        static void Receive()
        {
            var file = new FileInfo(Path.Combine(directory, "request.json"));
            if (!file.Exists || file.Length > 16384) return;
            var req = JsonUtility.FromJson<Request>(File.ReadAllText(file.FullName));
            if (req == null || req.session != Session || string.IsNullOrEmpty(req.id) || req.id == lastRequest) return;
            lastRequest = req.id;
            Object obj = null;
            if (req.revision == revision && req.node >= 0 && req.node < Objects.Count) obj = Objects[req.node];
            else if (req.node == -1 && req.path != null && req.path.StartsWith("Assets/", StringComparison.Ordinal)
                && !req.path.Contains("..") && !req.path.Contains("\\"))
                obj = AssetDatabase.LoadMainAssetAtPath(req.path);
            if (obj)
            {
                Selection.activeObject = obj;
                EditorGUIUtility.PingObject(obj);
                response = "Selected " + obj.name;
            }
            else response = "Selection unavailable. Refresh the hierarchy.";
            heartbeat = 0;
            Mark();
        }

        static Snapshot Capture()
        {
            var data = new Snapshot { revision = ++revision };
            Objects.Clear();
            fieldCount = 0;
            for (var i = 0; i < SceneManager.sceneCount; i++)
            {
                var scene = SceneManager.GetSceneAt(i);
                if (!scene.isLoaded) continue;
                data.scenes++;
                foreach (var root in scene.GetRootGameObjects())
                    Visit(root, -1, scene.path == "" ? scene.name : scene.path, data, 0);
            }
            var selected = Selection.activeObject;
            data.selected = selected ? AssetDatabase.GetAssetPath(selected) : "";
            if (selected is ScriptableObject && data.selected.StartsWith("Assets/", StringComparison.Ordinal))
                data.scriptable = Inspect(selected, data);
            return data;
        }

        static void Visit(GameObject obj, int parent, string scene, Snapshot data, int depth)
        {
            if (data.nodes.Count >= 1500 || depth >= 80) { data.truncated = true; return; }
            var node = new Node { name = obj.name, scene = scene, active = obj.activeInHierarchy, parent = parent, id = Objects.Count };
            Objects.Add(obj);
            data.nodes.Add(node);
            foreach (var component in obj.GetComponents<Component>())
                node.components.Add(Inspect(component, data));
            foreach (Transform child in obj.transform) Visit(child.gameObject, node.id, scene, data, depth + 1);
        }

        static Part Inspect(Object target, Snapshot data)
        {
            if (!target) { data.issues++; return new Part { type = "Missing script", missing = true }; }
            var part = new Part { type = target.GetType().Name };
            using (var so = new SerializedObject(target))
            {
                var p = so.GetIterator();
                int visited = 0;
                while (p.NextVisible(true))
                {
                    if (fieldCount >= 16000) { data.truncated = part.truncated = true; break; }
                    if (++visited > 96 || part.fields.Count >= 32) { part.truncated = true; break; }
                    var field = new Field { name = p.propertyPath };
                    switch (p.propertyType)
                    {
                        case SerializedPropertyType.ObjectReference:
                            var value = p.objectReferenceValue;
                            field.broken = !value && p.objectReferenceEntityIdValue != EntityId.None;
                            if (field.broken) data.issues++;
                            field.value = value ? value.name : field.broken ? "Broken reference" : "None";
                            break;
                        case SerializedPropertyType.Integer: field.value = p.longValue.ToString(); break;
                        case SerializedPropertyType.Boolean: field.value = p.boolValue.ToString(); break;
                        case SerializedPropertyType.Float: field.value = p.doubleValue.ToString("G5"); break;
                        case SerializedPropertyType.String: field.value = p.stringValue; break;
                        case SerializedPropertyType.Enum: field.value = p.intValue.ToString(); break;
                        default: continue;
                    }
                    if (field.value != null && field.value.Length > 160) field.value = field.value.Substring(0,160);
                    part.fields.Add(field);
                    fieldCount++;
                }
            }
            return part;
        }
    }
}
